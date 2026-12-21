import rawAssets from "./assets.json";

export type AssetManifest = { web: string[]; live: string[]; voice: string[]; music: boolean };
const assets = rawAssets as AssetManifest;
export default assets;
