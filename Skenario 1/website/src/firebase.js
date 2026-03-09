// src/firebase.js
import { initializeApp } from 'firebase/app'
import { getFirestore } from 'firebase/firestore' // Jika pakai Firestore
import { getAuth } from 'firebase/auth' // Jika pakai Auth

const firebaseConfig = {
  apiKey: 'AIzaSyB5K5spzNg-6h8h7v8FpwGzB7idnokgWJ4',
  authDomain: 'hallelujah-project.firebaseapp.com',
  projectId: 'hallelujah-project',
  storageBucket: 'hallelujah-project.firebasestorage.app',
  messagingSenderId: '405007520323',
  appId: '1:405007520323:web:d48a9caae65dbcce45baf6',
  measurementId: 'G-JX5JG91065',
}

// Inisialisasi Firebase
const app = initializeApp(firebaseConfig)

// Export layanan yang ingin digunakan
const db = getFirestore(app)
const auth = getAuth(app)

export { db, auth }
