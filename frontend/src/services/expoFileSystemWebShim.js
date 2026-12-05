// The Sherpa browser bundle imports ArchiveService even though ArcDraw only
// uses its in-memory WebAssembly ASR path. Keep that unused native helper
// import resolvable without bringing Expo's filesystem runtime into Vite.
const unsupported = () => Promise.reject(new Error("Expo file-system APIs are unavailable in the ArcDraw browser voice runtime."));

const FileSystem = {
  documentDirectory: "/",
  getInfoAsync: unsupported,
  makeDirectoryAsync: unsupported,
  createDownloadResumable: unsupported,
  deleteAsync: unsupported
};

export const documentDirectory = FileSystem.documentDirectory;
export const getInfoAsync = FileSystem.getInfoAsync;
export const makeDirectoryAsync = FileSystem.makeDirectoryAsync;
export const createDownloadResumable = FileSystem.createDownloadResumable;
export const deleteAsync = FileSystem.deleteAsync;
export default FileSystem;
