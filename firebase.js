
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyC1_h4yRcAkyXy99pnLdQheLsqwh1soUbg",
  authDomain: "sales-management-7864.firebaseapp.com",
  projectId: "sales-management-7864",
  storageBucket: "sales-management-7864.firebasestorage.app",
  messagingSenderId: "157403592549",
  appId: "1:157403592549:web:4bee9af2b87cf0782c138c"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export default app;
