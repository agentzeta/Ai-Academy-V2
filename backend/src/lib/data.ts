import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/** Shared JSON catalogues (curriculum, learning materials) live in the website's assets/data folder.
 *  In development the API runs from backend/, so the default is ../assets/data; the Docker image copies them to /app/data. */
export const dataDir = () => resolve(process.env.DATA_DIR ?? resolve(process.cwd(), "../assets/data"));
export const readData = <T>(file: string): T => JSON.parse(readFileSync(resolve(dataDir(), file), "utf8")) as T;
