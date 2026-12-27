export type Device = { id: string; ip: string; name: string; mac?: string };
export type Result = {
  devices?: Device[];
  mac?: string;
  message?: string;
  error?: string;
};
export type MediaResult = {
  active?: boolean;
  fetched?: boolean;
  name?: string;
  message?: string;
  error?: string;
};
declare global {
  interface Window {
    desktop: {
      media(
        action: "file" | "stop" | "status" | "screen" | "disconnect",
        ip?: string,
      ): Promise<MediaResult>;
      quit(): void;
      state(active: boolean): void;
      onStop(fn: () => void): () => void;
      tv: (action: TvAction, ip: string, mac: string) => Promise<Result>;
    };
  }
}
export type TvAction =
  | "jellyfinAddress"
  | "netflix"
  | "jellyfin"
  | "pair"
  | "discover"
  | "wake"
  | "off"
  | "up"
  | "down"
  | "mute"
  | "sound";
export const desktop = window.desktop;
