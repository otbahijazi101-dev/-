export type Track = {
  id: string;
  title: string;
  artist: string | null;
  // Duration in seconds, 0 when unknown.
  dur: number;
  // Up to 48 amplitude values between 0 and 1, or null when none was stored.
  wave: number[] | null;
  cover: boolean;
};

export type ReadyList = { id: string; title: string; ids: string[] };

// `logo` is true when the admin has set a site logo, shown in place of the wave mark.
export type Catalog = { siteName: string; logo: boolean; tracks: Track[]; lists: ReadyList[] };
