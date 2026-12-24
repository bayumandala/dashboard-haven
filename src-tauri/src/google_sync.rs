use std::{
    collections::HashSet,
    fs,
    io::{BufRead, BufReader, Read, Write},
    net::{Ipv4Addr, TcpListener},
    path::PathBuf,
    sync::OnceLock,
    time::{Duration, Instant},
};

use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use rand::{RngCore, rngs::OsRng};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use serde_json::json;
use sha2::{Digest, Sha256};
use sqlx::{Connection, SqliteConnection};
use tauri::{AppHandle, Manager, async_runtime};
use tauri_plugin_http::reqwest::{self, Client, Response, Url};
use tauri_plugin_opener::OpenerExt;

use crate::{backup, google_sync_snapshot as snapshot, paths};

const SCOPE: &str = "https://www.googleapis.com/auth/drive.appdata";
const NAME: &str = "Haven snapshot.json";
const FILES: &str = "https://www.googleapis.com/drive/v3/files";
const MAX_BYTES: usize = 5_000_000;
const BUSY: &str = "Sinkronisasi Google sedang berjalan.";
const REAUTH: &str = "Sesi Google berakhir. Hubungkan kembali akun yang sama.";
const CONFIG: &str = "google-oauth.json";
const PROFILE_FILE: &str = "google-profile";

static OPERATION: async_runtime::Mutex<()> = async_runtime::Mutex::const_new(());
static HTTP: OnceLock<Result<Client, String>> = OnceLock::new();

pub(crate) struct Profile(Option<String>);

impl Profile {
    pub fn directory(&self, app: &AppHandle) -> Result<PathBuf, String> {
        let root = paths::root_data_dir(app)?;
        Ok(match &self.0 {
            Some(id) => root.join("profiles").join(id),
            None => root,
        })
    }
}

pub(crate) fn load_profile(app: &AppHandle) -> Result<(), String> {
    let path = paths::root_data_dir(app)?.join(PROFILE_FILE);
    let id = match fs::read_to_string(path) {
        Ok(id) if valid_account_id(&id) => Some(id),
        Ok(_) => return Err("Profil Google Haven tidak valid.".into()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => None,
        Err(e) => return Err(e.to_string()),
    };
    app.manage(Profile(id));
    Ok(())
}

fn valid_account_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 255 && id.bytes().all(|b| b.is_ascii_digit())
}

#[derive(Deserialize)]
struct DesktopCredentials {
    client_id: String,
    client_secret: Option<String>,
}

fn config(app: &AppHandle) -> Result<Option<DesktopCredentials>, String> {
    #[derive(Deserialize)]
    struct DownloadedCredentials {
        installed: DesktopCredentials,
    }

    let credentials = match fs::read_to_string(paths::root_data_dir(app)?.join(CONFIG)) {
        Ok(contents) => Some(
            serde_json::from_str::<DownloadedCredentials>(&contents)
                .map_err(|_| "Gunakan JSON kredensial OAuth tipe Desktop app.".to_string())?
                .installed,
        ),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => option_env!("HAVEN_GOOGLE_CLIENT_ID")
            .map(|id| DesktopCredentials {
                client_id: id.into(),
                client_secret: option_env!("HAVEN_GOOGLE_CLIENT_SECRET").map(str::to_owned),
            }),
        Err(e) => return Err(e.to_string()),
    };
    if credentials
        .as_ref()
        .is_some_and(|value| !value.client_id.ends_with(".apps.googleusercontent.com"))
    {
        return Err("Google OAuth Client ID tidak valid.".into());
    }
    Ok(credentials)
}

#[derive(Serialize, Deserialize)]
struct StoredAuth {
    email: String,
    refresh_token: String,
}

fn credential(id: &str) -> Result<keyring::Entry, String> {
    keyring::Entry::new("com.haven.app.google", id)
        .map_err(|_| "Windows Credential Manager tidak dapat dibuka.".into())
}

fn load_auth(id: &str) -> Result<Option<StoredAuth>, String> {
    match credential(id)?.get_password() {
        Ok(value) => serde_json::from_str(&value)
            .map(Some)
            .map_err(|_| REAUTH.into()),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(_) => Err("Kredensial Google tidak dapat dibaca.".into()),
    }
}

fn save_auth(id: &str, auth: &StoredAuth) -> Result<(), String> {
    let value = serde_json::to_string(auth).map_err(|_| "Gagal menyiapkan kredensial Google.")?;
    credential(id)?
        .set_password(&value)
        .map_err(|_| "Gagal menyimpan kredensial di Windows Credential Manager.".into())
}

fn http() -> Result<&'static Client, String> {
    HTTP.get_or_init(|| {
        Client::builder()
            .timeout(Duration::from_secs(30))
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .map_err(|_| "Gagal menyiapkan koneksi Google.".into())
    })
    .as_ref()
    .map_err(Clone::clone)
}

fn random_value() -> Result<String, String> {
    let mut bytes = [0u8; 32];
    OsRng
        .try_fill_bytes(&mut bytes)
        .map_err(|_| "Gagal menyiapkan kode acak.")?;
    Ok(URL_SAFE_NO_PAD.encode(bytes))
}

fn receive_code(listener: TcpListener, state: &str, redirect: &Url) -> Result<String, String> {
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let deadline = Instant::now() + Duration::from_secs(150);
    while Instant::now() < deadline {
        let (mut stream, _) = match listener.accept() {
            Ok(socket) => socket,
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(100));
                continue;
            }
            Err(e) => return Err(e.to_string()),
        };
        stream.set_read_timeout(Some(Duration::from_secs(2))).ok();
        stream.set_write_timeout(Some(Duration::from_secs(2))).ok();
        let mut first_line = String::new();
        if BufReader::new((&stream).take(8192))
            .read_line(&mut first_line)
            .is_err()
        {
            continue;
        }
        let mut parts = first_line.split_whitespace();
        let target = parts
            .next()
            .filter(|method| *method == "GET")
            .and_then(|_| parts.next())
            .filter(|uri| uri.starts_with("/google/callback?"));
        let callback = target.and_then(|target| redirect.join(target).ok());
        if let Some(callback) = callback {
            let args: std::collections::HashMap<_, _> = callback.query_pairs().collect();
            if args
                .get("state")
                .is_some_and(|returned| returned.as_ref() == state)
            {
                let code = args.get("code").map(ToString::to_string);
                let message = if code.is_some() {
                    "Google sudah merespons. Kembali ke Haven untuk menyelesaikan koneksi."
                } else {
                    "Google tidak memberikan izin. Kembali ke Haven."
                };
                let _ = write!(
                    stream,
                    "HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nCache-Control: no-store\r\nConnection: close\r\nContent-Length: {}\r\n\r\n{message}",
                    message.len()
                );
                return code.ok_or_else(|| "Login Google dibatalkan atau izin ditolak.".into());
            }
        }
        let _ = stream.write_all(
            b"HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
        );
    }
    Err("Waktu login habis. Coba hubungkan Google lagi.".into())
}

#[derive(Deserialize)]
struct Tokens {
    access_token: String,
    refresh_token: Option<String>,
}

fn network(_: reqwest::Error) -> String {
    "Koneksi ke Google gagal. Periksa koneksi internet dan coba lagi.".into()
}

async fn token<'a>(
    config: &'a DesktopCredentials,
    mut fields: Vec<(&'a str, &'a str)>,
) -> Result<Tokens, String> {
    fields.push(("client_id", &config.client_id));
    if let Some(secret) = config
        .client_secret
        .as_deref()
        .filter(|secret| !secret.is_empty())
    {
        fields.push(("client_secret", secret));
    }
    let response = http()?
        .post("https://oauth2.googleapis.com/token")
        .form(&fields)
        .send()
        .await
        .map_err(network)?;
    if !response.status().is_success() {
        let body = response.text().await.map_err(network)?;
        let error = serde_json::from_str::<serde_json::Value>(&body).ok();
        return Err(
            match error.as_ref().and_then(|value| value["error"].as_str()) {
                Some("invalid_grant") => REAUTH.into(),
                Some("invalid_client" | "unauthorized_client") => {
                    "Google menolak kredensial OAuth desktop Haven.".into()
                }
                _ => {
                    "Google tidak dapat memberikan akses. Periksa konfigurasi OAuth dan izin akun."
                        .into()
                }
            },
        );
    }
    parse_json(response).await
}

async fn parse_json<T: DeserializeOwned>(response: Response) -> Result<T, String> {
    let bytes = read_response(response).await?;
    serde_json::from_slice(&bytes).map_err(|_| "Google mengembalikan data yang tidak valid.".into())
}

async fn read_response(mut response: Response) -> Result<Vec<u8>, String> {
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(network)? {
        if bytes.len() + chunk.len() > MAX_BYTES {
            return Err("Data Google Drive melampaui batas snapshot 5 MB.".into());
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Status {
    configured: bool,
    active: bool,
    email: Option<String>,
    config_path: String,
    config_error: Option<String>,
    last_synced_at: Option<String>,
}

#[tauri::command]
pub(crate) async fn google_sync_status(app: AppHandle) -> Result<Status, String> {
    let account = app.state::<Profile>().0.clone();
    let auth = account
        .as_deref()
        .and_then(|id| load_auth(id).ok().flatten());
    let (configured, config_error) = match config(&app) {
        Ok(value) => (value.is_some(), None),
        Err(error) => (false, Some(error)),
    };
    let last_synced_at = if account.is_some() {
        let mut conn = snapshot::connect(&paths::db_path(&app)?).await?;
        snapshot::baseline(&mut conn)
            .await?
            .map(|base| base.synced_at)
    } else {
        None
    };
    Ok(Status {
        configured,
        active: account.is_some(),
        email: auth.map(|auth| auth.email),
        config_path: paths::root_data_dir(&app)?
            .join(CONFIG)
            .to_string_lossy()
            .into_owned(),
        config_error,
        last_synced_at,
    })
}

#[tauri::command]
pub(crate) async fn google_sign_in(app: AppHandle, copy_local: bool) -> Result<bool, String> {
    let _operation = OPERATION.try_lock().map_err(|_| BUSY.to_string())?;
    let config =
        config(&app)?.ok_or_else(|| "Kredensial Google Haven belum dikonfigurasi.".to_string())?;
    let current = app.state::<Profile>().0.clone();
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).map_err(|e| e.to_string())?;
    let redirect = Url::parse(&format!(
        "http://127.0.0.1:{}/google/callback",
        listener.local_addr().map_err(|e| e.to_string())?.port()
    ))
    .map_err(|e| e.to_string())?;
    let verifier = random_value()?;
    let state = random_value()?;
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    let scopes = format!("openid email {SCOPE}");
    let mut url = Url::parse("https://accounts.google.com/o/oauth2/v2/auth").unwrap();
    url.query_pairs_mut().extend_pairs([
        ("client_id", config.client_id.as_str()),
        ("redirect_uri", redirect.as_str()),
        ("response_type", "code"),
        ("scope", &scopes),
        ("state", &state),
        ("code_challenge", &challenge),
        ("code_challenge_method", "S256"),
        ("access_type", "offline"),
        ("prompt", "consent select_account"),
    ]);
    app.opener()
        .open_url(url.as_str(), None::<&str>)
        .map_err(|_| "Gagal membuka browser.")?;
    let callback_redirect = redirect.clone();
    let code =
        async_runtime::spawn_blocking(move || receive_code(listener, &state, &callback_redirect))
            .await
            .map_err(|_| "Gagal menerima respons login Google.")??;
    let tokens = token(
        &config,
        vec![
            ("grant_type", "authorization_code"),
            ("code", &code),
            ("code_verifier", &verifier),
            ("redirect_uri", redirect.as_str()),
        ],
    )
    .await?;
    drive_response(
        http()?
            .get(FILES)
            .query(&[
                ("spaces", "appDataFolder"),
                ("fields", "files(id)"),
                ("pageSize", "1"),
            ])
            .bearer_auth(&tokens.access_token)
            .send()
            .await
            .map_err(network)?,
    )?;
    #[derive(Deserialize)]
    struct UserInfo {
        sub: String,
        email: String,
    }
    let user: UserInfo = parse_json(drive_response(
        http()?
            .get("https://openidconnect.googleapis.com/v1/userinfo")
            .bearer_auth(tokens.access_token)
            .send()
            .await
            .map_err(network)?,
    )?)
    .await?;
    if !valid_account_id(&user.sub) {
        return Err("Google mengembalikan ID akun yang tidak valid.".into());
    }
    if current.as_ref().is_some_and(|id| id != &user.sub) {
        return Err(
            "Gunakan akun Google yang sama, atau keluar dari profil ini terlebih dahulu.".into(),
        );
    }
    let auth = StoredAuth {
        email: user.email,
        refresh_token: tokens
            .refresh_token
            .ok_or_else(|| "Google tidak memberikan izin sinkronisasi offline.".to_string())?,
    };
    if current.is_some() {
        save_auth(&user.sub, &auth)?;
        return Ok(false);
    }

    let dir = Profile(Some(user.sub.clone())).directory(&app)?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let target = dir.join(paths::DB_FILENAME);
    if copy_local && !target.exists() {
        let temp = dir.join(format!("import-{}.db", random_value()?));
        let result = async {
            backup::vacuum_into_file(&paths::db_path(&app)?, &temp).await?;
            let mut copy = snapshot::connect(&temp).await?;
            snapshot::prepare_profile_copy(&mut copy).await?;
            copy.close().await.map_err(snapshot::db_error)?;
            fs::rename(&temp, &target).map_err(|e| e.to_string())
        }
        .await;
        if result.is_err() {
            let _ = fs::remove_file(&temp);
        }
        result?;
    }
    save_auth(&user.sub, &auth)?;
    let root = paths::root_data_dir(&app)?;
    let temp = root.join("google-profile.tmp");
    fs::write(&temp, &user.sub).map_err(|e| e.to_string())?;
    fs::rename(temp, root.join(PROFILE_FILE)).map_err(|e| e.to_string())?;
    app.request_restart();
    Ok(true)
}

#[tauri::command]
pub(crate) async fn google_sign_out(app: AppHandle) -> Result<(), String> {
    let _operation = OPERATION.try_lock().map_err(|_| BUSY.to_string())?;
    let profile = app.state::<Profile>();
    let id = profile
        .0
        .as_deref()
        .ok_or("Haven sedang memakai profil lokal.")?;
    match credential(id)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => {}
        Err(_) => return Err("Gagal menghapus sesi dari Windows Credential Manager.".into()),
    }
    fs::remove_file(paths::root_data_dir(&app)?.join(PROFILE_FILE)).map_err(|e| e.to_string())?;
    app.request_restart();
    Ok(())
}

fn drive_response(response: Response) -> Result<Response, String> {
    match response.status().as_u16() {
        200..=299 => Ok(response),
        401 => Err(REAUTH.into()),
        403 => Err("Google menolak akses. Pastikan Drive API aktif dan Haven diberi izin.".into()),
        429 => Err("Batas permintaan Google Drive tercapai. Coba lagi nanti.".into()),
        status => Err(format!("Sinkronisasi Google gagal (HTTP {status}).")),
    }
}

#[derive(Deserialize, Serialize)]
pub(crate) struct Revision {
    id: String,
    #[serde(rename = "createdTime")]
    created_time: String,
    #[serde(skip_serializing)]
    description: String,
}

#[derive(Deserialize, Serialize)]
struct RevisionInfo {
    version: u32,
    parents: Vec<String>,
}

fn valid_file_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 255
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

async fn remote_heads(
    access: &str,
    base_id: Option<&str>,
) -> Result<(Vec<Revision>, bool), String> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Page {
        files: Vec<Revision>,
        next_page_token: Option<String>,
        #[serde(default)]
        incomplete_search: bool,
    }
    let query = format!("name = '{NAME}' and trashed = false");
    let mut revisions = Vec::new();
    let mut cursor = String::new();
    loop {
        let mut request = http()?.get(FILES).bearer_auth(access).query(&[
            ("spaces", "appDataFolder"),
            ("q", query.as_str()),
            ("pageSize", "100"),
            (
                "fields",
                "nextPageToken,incompleteSearch,files(id,createdTime,description)",
            ),
        ]);
        if !cursor.is_empty() {
            request = request.query(&[("pageToken", &cursor)]);
        }
        let page: Page =
            parse_json(drive_response(request.send().await.map_err(network)?)?).await?;
        if page.incomplete_search {
            return Err("Drive belum mengembalikan semua versi Haven. Coba lagi.".into());
        }
        revisions.extend(page.files);
        match page.next_page_token {
            Some(next) if next != cursor => cursor = next,
            Some(_) => return Err("Daftar snapshot Google Drive tidak valid.".into()),
            None => break,
        }
    }
    let mut parents = HashSet::new();
    for revision in &revisions {
        let info: RevisionInfo = serde_json::from_str(&revision.description)
            .map_err(|_| "Metadata versi Google Drive tidak valid.")?;
        if info.version != 1 || !valid_file_id(&revision.id) {
            return Err("Versi Drive memerlukan versi Haven yang kompatibel.".into());
        }
        parents.extend(info.parents);
    }
    let contains_base = base_id.is_some_and(|id| {
        parents.contains(id) || revisions.iter().any(|revision| revision.id == id)
    });
    let has_revisions = !revisions.is_empty();
    revisions.retain(|revision| !parents.contains(&revision.id));
    if has_revisions && revisions.is_empty() {
        return Err("Tidak ada versi aktif yang valid di Google Drive.".into());
    }
    revisions.sort_by(|a, b| a.id.cmp(&b.id));
    Ok((revisions, contains_base))
}

async fn download(access: &str, id: &str) -> Result<snapshot::Snapshot, String> {
    let response = http()?
        .get(format!("{FILES}/{id}"))
        .query(&[("alt", "media")])
        .bearer_auth(access)
        .send()
        .await
        .map_err(network)?;
    snapshot::Snapshot::decode(&read_response(drive_response(response)?).await?)
}

async fn upload(
    access: &str,
    data: &snapshot::Snapshot,
    heads: &[Revision],
) -> Result<String, String> {
    let description = serde_json::to_string(&RevisionInfo {
        version: 1,
        parents: heads.iter().map(|head| head.id.clone()).collect(),
    })
    .map_err(|e| e.to_string())?;
    let metadata =
        json!({ "name": NAME, "parents": ["appDataFolder"], "description": description });
    let data = serde_json::to_string(data).map_err(|e| e.to_string())?;
    let boundary = random_value()?;
    let body = format!(
        "--{boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{metadata}\r\n--{boundary}\r\nContent-Type: application/json\r\n\r\n{data}\r\n--{boundary}--\r\n"
    );
    if body.len() > MAX_BYTES {
        return Err("Data Haven melampaui batas snapshot Drive 5 MB.".into());
    }
    #[derive(Deserialize)]
    struct Created {
        id: String,
    }
    let response = http()?
        .post("https://www.googleapis.com/upload/drive/v3/files")
        .query(&[("uploadType", "multipart"), ("fields", "id")])
        .header(
            "Content-Type",
            format!("multipart/related; boundary={boundary}"),
        )
        .bearer_auth(access)
        .body(body)
        .send()
        .await
        .map_err(network)?;
    Ok(parse_json::<Created>(drive_response(response)?).await?.id)
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub(crate) enum Decision {
    KeepLocal { heads: Vec<String> },
    UseRemote { heads: Vec<String>, id: String },
}

#[derive(Serialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub(crate) enum Outcome {
    LocalOnly,
    Synced {
        at: String,
        applied: bool,
    },
    Conflict {
        heads: Vec<Revision>,
        local_digest: String,
    },
}

async fn synced(
    conn: &mut SqliteConnection,
    id: String,
    digest: String,
    applied: bool,
) -> Result<Outcome, String> {
    let at: String = sqlx::query_scalar("SELECT strftime('%Y-%m-%dT%H:%M:%fZ', 'now')")
        .fetch_one(&mut *conn)
        .await
        .map_err(snapshot::db_error)?;
    snapshot::save_baseline(
        conn,
        &snapshot::Baseline {
            id,
            digest,
            synced_at: at.clone(),
        },
    )
    .await?;
    Ok(Outcome::Synced { at, applied })
}

async fn apply_remote(
    conn: &mut SqliteConnection,
    app: &AppHandle,
    expected: &str,
    data: &snapshot::Snapshot,
    id: String,
) -> Result<Outcome, String> {
    let path = paths::db_path(app)?;
    let safety = paths::data_dir(app)?.join("pre-drive-sync");
    fs::create_dir_all(&safety).map_err(|e| e.to_string())?;
    let safety_path = safety.join(format!("haven-{}.db", random_value()?));
    if let Err(error) = backup::vacuum_into_file(&path, &safety_path).await {
        let _ = fs::remove_file(&safety_path);
        return Err(error);
    }
    let mut tx = conn
        .begin_with("BEGIN IMMEDIATE")
        .await
        .map_err(snapshot::db_error)?;
    if snapshot::read(&mut tx).await?.digest()? != expected {
        return Err("Data lokal berubah saat sinkronisasi. Jalankan sinkronisasi lagi.".into());
    }
    snapshot::apply(&mut tx, data).await?;
    let stored_digest = snapshot::read(&mut tx).await?.digest()?;
    let outcome = synced(&mut tx, id, stored_digest, true).await?;
    tx.commit().await.map_err(snapshot::db_error)?;
    Ok(outcome)
}

#[tauri::command]
pub(crate) async fn google_sync_now(
    app: AppHandle,
    decision: Option<Decision>,
    expected_local: Option<String>,
) -> Result<Outcome, String> {
    let _operation = OPERATION.try_lock().map_err(|_| BUSY.to_string())?;
    let Some(account) = app.state::<Profile>().0.clone() else {
        return Ok(Outcome::LocalOnly);
    };
    let config = config(&app)?.ok_or("Kredensial Google Haven belum dikonfigurasi.")?;
    let mut auth = load_auth(&account)?.ok_or(REAUTH)?;
    let tokens = token(
        &config,
        vec![
            ("grant_type", "refresh_token"),
            ("refresh_token", &auth.refresh_token),
        ],
    )
    .await?;
    if let Some(refresh_token) = tokens.refresh_token {
        auth.refresh_token = refresh_token;
        save_auth(&account, &auth)?;
    }
    let access = &tokens.access_token;
    let path = paths::db_path(&app)?;
    let mut conn = snapshot::connect(&path).await?;
    let mut tx = conn.begin().await.map_err(snapshot::db_error)?;
    let base = snapshot::baseline(&mut tx).await?;
    let local = snapshot::read(&mut tx).await?;
    tx.commit().await.map_err(snapshot::db_error)?;
    let local_digest = local.digest()?;
    let (heads, contains_base) =
        remote_heads(access, base.as_ref().map(|base| base.id.as_str())).await?;

    if let Some(decision) = decision {
        let (expected_heads, version) = match decision {
            Decision::KeepLocal { heads } => (heads, None),
            Decision::UseRemote { heads, id } => (heads, Some(id)),
        };
        if expected_local.as_deref() != Some(&local_digest)
            || !heads.iter().map(|head| &head.id).eq(expected_heads.iter())
        {
            return Ok(Outcome::Conflict {
                heads,
                local_digest,
            });
        }
        if let Some(id) = version {
            if !heads.iter().any(|head| head.id == id) {
                return Err("Versi Drive yang dipilih sudah berubah.".into());
            }
            let data = download(access, &id).await?;
            let mut outcome = apply_remote(&mut conn, &app, &local_digest, &data, id).await?;
            if heads.len() > 1 {
                let applied = snapshot::baseline(&mut conn)
                    .await?
                    .ok_or("Versi lokal yang baru diterapkan tidak ditemukan.")?;
                let merged = upload(access, &data, &heads).await?;
                outcome = synced(&mut conn, merged, applied.digest, true).await?;
            }
            return Ok(outcome);
        }
        let id = upload(access, &local, &heads).await?;
        return synced(&mut conn, id, local_digest, false).await;
    }

    match heads.as_slice() {
        [] if base.is_none() => {
            let id = upload(access, &local, &heads).await?;
            return synced(&mut conn, id, local_digest, false).await;
        }
        [remote] => {
            if let Some(base) = &base {
                if remote.id == base.id {
                    if local_digest == base.digest {
                        return Ok(Outcome::Synced {
                            at: base.synced_at.clone(),
                            applied: false,
                        });
                    }
                    let id = upload(access, &local, &heads).await?;
                    return synced(&mut conn, id, local_digest, false).await;
                }
            }
            let remote_data = download(access, &remote.id).await?;
            if remote_data.digest()? == local_digest {
                return synced(&mut conn, remote.id.clone(), local_digest, false).await;
            }
            if contains_base && base.is_some_and(|base| base.digest == local_digest) {
                return apply_remote(
                    &mut conn,
                    &app,
                    &local_digest,
                    &remote_data,
                    remote.id.clone(),
                )
                .await;
            }
        }
        _ => {}
    }
    Ok(Outcome::Conflict {
        heads,
        local_digest,
    })
}
