import { invoke } from "@tauri-apps/api/core";

export interface Server {
  name: string;
  url: string;
}

export async function validateUrl(url: string): Promise<boolean> {
  return invoke<boolean>("validate_url", { url });
}

export async function saveServer(name: string, url: string): Promise<void> {
  return invoke("save_server", { name, url });
}

export async function listServers(): Promise<Server[]> {
  return invoke<Server[]>("list_servers");
}

export async function deleteServer(url: string): Promise<void> {
  return invoke("delete_server", { url });
}
