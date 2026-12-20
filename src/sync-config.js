// Free app IDs for signing in. They're public by design (no secrets here).
// Microsoft: portal.azure.com › App registrations › New. Accounts: "personal Microsoft accounts and work or school".
//   Platform: Single-page application, redirect URI = the app's address (e.g. https://mmacwana-x.github.io/Greenbound/).
//   API permissions: Microsoft Graph › Files.ReadWrite.AppFolder, User.Read, offline_access.
// Google: console.cloud.google.com › APIs & Services. Enable the Google Drive API. OAuth consent screen (External).
//   Credentials › OAuth client ID › Web application. Authorized JavaScript origin: https://mmacwana-x.github.io
//   Authorized redirect URI: the app's address. Scope used: drive.appdata (a hidden folder only Greenbound can see).
export const SYNC_IDS = {
  onedrive: '',
  gdrive: ''
};
