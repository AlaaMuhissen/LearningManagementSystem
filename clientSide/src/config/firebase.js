import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

// Safari blocks the Google/Facebook sign-in window from talking to our page
// when that window runs on another site (firebaseapp.com). On these hosts,
// vercel.json forwards /__/auth/* to Firebase, so sign-in runs on our own
// address instead. Each host listed here must also be added as an authorized
// redirect URI (https://<host>/__/auth/handler) in Google Cloud and Facebook.
// Paused until https://learning-management-system-xr3x.vercel.app/__/auth/handler
// is accepted by the Google OAuth client. To turn it back on, put the host back:
// const SAME_SITE_AUTH_HOSTS = ["learning-management-system-xr3x.vercel.app"];
const SAME_SITE_AUTH_HOSTS = [];

const host = typeof window !== "undefined" ? window.location.host : "";
export const usesSameSiteAuth = SAME_SITE_AUTH_HOSTS.includes(host);

const firebaseConfig = {
  apiKey: "AIzaSyBoUzorQTyh8t5mkpvygExujpY0QtXs1oU",
  authDomain: usesSameSiteAuth ? host : "learningmanagementsystem-fa968.firebaseapp.com",
  projectId: "learningmanagementsystem-fa968",
  storageBucket: "learningmanagementsystem-fa968.appspot.com",
  messagingSenderId: "561927091463",
  appId: "1:561927091463:web:54dacd0cc4bcea7b8ac1a2",
  measurementId: "G-2P1V2CJ88B"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
