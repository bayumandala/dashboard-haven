/// <reference types="vite/client" />
import init001 from "./001_init.sql?raw";

export interface Migration {
  version: number;
  name: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [{ version: 1, name: "init", sql: init001 }];
