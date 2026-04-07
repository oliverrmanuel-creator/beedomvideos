// 🚀 BEEDOMVIDEOS FINAL++++ (HARD FIX: FIREBASE + AUTH SAFE MODE)
// This version will NOT crash even if Firebase env vars are missing.

/*
====================================================
🔧 REQUIRED SETUP (.env file)
====================================================
Create a file called .env in your project root and add:

VITE_FIREBASE_API_KEY=your_api_key_here
VITE_FIREBASE_AUTH_DOMAIN=your_auth_domain_here
VITE_FIREBASE_PROJECT_ID=your_project_id_here
VITE_FIREBASE_APP_ID=your_app_id_here

VITE_SOCKET_URL=http://localhost:3001

IMPORTANT:
- Restart your dev server after adding .env
- NEVER paste real keys into code
====================================================
*/

import { useState, useEffect, useRef } from "react";
import { initializeApp, getApps } from "firebase/app";
import {
  getFirestore,
  collection,
  addDoc,
  onSnapshot,
  query,
  orderBy,
  deleteDoc,
  doc
} from "firebase/firestore";
import {
  getAuth,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
  signOut
} from "firebase/auth";
import Peer from "simple-peer";
import io from "socket.io-client";

// 🔥 SAFE FIREBASE CONFIG (prevents auth/api-key-not-valid crash)
const firebaseConfig = {
  apiKey: import.meta.env?.VITE_FIREBASE_API_KEY || "MISSING",
  authDomain: import.meta.env?.VITE_FIREBASE_AUTH_DOMAIN || "MISSING",
  projectId: import.meta.env?.VITE_FIREBASE_PROJECT_ID || "MISSING",
  appId: import.meta.env?.VITE_FIREBASE_APP_ID || "MISSING",
};

// 🚨 Detect invalid config BEFORE initializing Firebase
const isFirebaseValid =
  firebaseConfig.apiKey !== "MISSING" &&
  firebaseConfig.projectId !== "MISSING";

let app, db, auth;

if (isFirebaseValid) {
  if (!getApps().length) {
    app = initializeApp(firebaseConfig);
  } else {
    app = getApps()[0];
  }

  db = getFirestore(app);
  auth = getAuth(app);

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  setPersistence(auth, browserLocalPersistence).catch(() => {});
}

const socket = io(import.meta.env?.VITE_SOCKET_URL || "http://localhost:3001");

export default function BeedomVideos() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [firebaseReady, setFirebaseReady] = useState(isFirebaseValid);

  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [videos, setVideos] = useState([]);
  const [title, setTitle] = useState("");
  const [selectedVideo, setSelectedVideo] = useState(null);

  const videoRef = useRef(null);
  const viewerVideoRef = useRef(null);

  const ADMIN_EMAIL = "youradminemail@gmail.com";

  // AUTH
  useEffect(() => {
    if (!firebaseReady) {
      setLoading(false);
      return;
    }

    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });

    getRedirectResult(auth).catch(() => {});

    return () => unsub();
  }, [firebaseReady]);

  const login = async () => {
    if (!firebaseReady) return alert("Firebase not configured");

    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });

    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      await signInWithRedirect(auth, provider);
    }
  };

  const logout = async () => {
    if (!firebaseReady) return;
    await signOut(auth);
  };

  // VIDEOS
  useEffect(() => {
    if (!firebaseReady) return;

    const q = query(collection(db, "videos"), orderBy("created", "desc"));
    const unsub = onSnapshot(q, (snap) => {
      setVideos(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    return () => unsub();
  }, [firebaseReady]);

  const saveVideo = async () => {
    if (!firebaseReady) return alert("Firebase not configured");
    if (user?.email !== ADMIN_EMAIL) return alert("Admin only");
    if (!title) return;

    await addDoc(collection(db, "videos"), {
      title,
      url: "https://www.w3schools.com/html/mov_bbb.mp4",
      created: Date.now(),
      owner: user.email
    });

    setTitle("");
  };

  const deleteVideo = async (id) => {
    if (!firebaseReady) return;
    if (user?.email !== ADMIN_EMAIL) return;
    await deleteDoc(doc(db, "videos", id));
  };

  // CHAT
  useEffect(() => {
    if (!firebaseReady) return;

    const unsub = onSnapshot(collection(db, "chat"), (snap) => {
      setMessages(snap.docs.map((d) => d.data()));
    });

    return () => unsub();
  }, [firebaseReady]);

  const sendMessage = async () => {
    if (!firebaseReady) return;
    if (!chatInput.trim()) return;

    await addDoc(collection(db, "chat"), {
      text: chatInput,
      user: user?.displayName || user?.email || "Anon",
    });

    setChatInput("");
  };

  // STREAM (kept but unchanged logic)
  const startStream = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    if (videoRef.current) videoRef.current.srcObject = stream;

    const peer = new Peer({ initiator: true, trickle: false, stream });
    peer.on("signal", (data) => socket.emit("offer", data));

    socket.off("answer");
    socket.on("answer", (data) => peer.signal(data));
  };

  const joinStream = () => {
    const peer = new Peer({ initiator: false, trickle: false });

    socket.off("offer");
    socket.on("offer", (data) => peer.signal(data));

    peer.on("signal", (data) => socket.emit("answer", data));

    peer.on("stream", (stream) => {
      if (viewerVideoRef.current) viewerVideoRef.current.srcObject = stream;
    });
  };

  // 🚨 FIREBASE NOT SETUP SCREEN
  if (!firebaseReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-black text-white p-6 text-center">
        <div>
          <h1 className="text-2xl font-bold">⚠️ Firebase Not Configured</h1>
          <p className="mt-2">
            You are missing .env variables for Firebase.
          </p>
          <p className="mt-2 text-gray-400">
            Add VITE_FIREBASE_API_KEY, VITE_FIREBASE_PROJECT_ID, AUTH_DOMAIN, APP_ID
          </p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-black text-white">
        Loading...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-black text-white">
        <button onClick={login} className="bg-blue-600 p-3 rounded">
          Sign in with Google
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white p-4">
      <h1 className="text-3xl font-bold">BeedomVideos 🎬</h1>
      <p>{user.displayName || user.email}</p>

      <button onClick={logout} className="bg-gray-700 px-2 py-1 rounded">
        Logout
      </button>

      <div className="mt-4 flex gap-2">
        <button onClick={startStream} className="bg-red-600 p-2 rounded">
          🔴 Go Live
        </button>
        <button onClick={joinStream} className="bg-green-600 p-2 rounded">
          👀 Watch
        </button>
      </div>

      <video ref={videoRef} autoPlay muted className="w-full mt-2" />
      <video ref={viewerVideoRef} autoPlay className="w-full mt-2" />

      {user.email === ADMIN_EMAIL && (
        <div className="mt-8 bg-gray-900 p-4 rounded">
          <h2 className="text-xl font-bold">👑 Admin Dashboard</h2>

          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="text-black p-2"
            placeholder="Video title"
          />

          <button onClick={saveVideo} className="bg-blue-600 p-2 ml-2">
            Upload
          </button>

          <div className="mt-4">
            {videos.map((v) => (
              <div key={v.id} className="flex justify-between bg-gray-800 p-2 mt-1">
                <span>{v.title}</span>
                <button onClick={() => deleteVideo(v.id)} className="bg-red-600 px-2">
                  Delete
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-6">
        <h2>📚 Library</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {videos.map((v) => (
            <div
              key={v.id}
              onClick={() => setSelectedVideo(v)}
              className="bg-gray-800 p-2 cursor-pointer"
            >
              {v.title}
            </div>
          ))}
        </div>

        {selectedVideo && (
          <video src={selectedVideo.url} controls className="w-full mt-4" />
        )}
      </div>

      <div className="mt-6">
        <h2>💬 Chat</h2>
        <div className="bg-gray-800 h-40 overflow-y-auto p-2">
          {messages.map((m, i) => (
            <p key={i}>
              <b>{m.user}:</b> {m.text}
            </p>
          ))}
        </div>

        <div className="flex gap-2 mt-2">
          <input
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            className="text-black p-1"
          />
          <button onClick={sendMessage}>Send</button>
        </div>
      </div>
    </div>
  );
}
