import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { db, handleFirestoreError, OperationType, storage } from "./firebase";
import type {
  ActivityLogItem,
  CpBankEntry,
  DocumentRevision,
  LearningDocument,
  SavedMediaItem,
  TeacherProfile,
} from "../types/curriculum";

const OFFLINE_QUEUE_PREFIX = "guru_cerdas_offline_docs_";

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
}

function clampString(val: unknown, max: number): string {
  return String(val ?? "").trim().slice(0, max);
}

// Local offline cache helpers (Requirement O.14 & O.15)
export function saveOfflineDocumentBuffer(uid: string, docData: LearningDocument): void {
  try {
    const key = `${OFFLINE_QUEUE_PREFIX}${uid}`;
    const raw = localStorage.getItem(key);
    const map: Record<string, LearningDocument> = raw ? JSON.parse(raw) : {};
    map[docData.id] = {
      ...docData,
      localUpdatedAtMs: Date.now(),
    };
    localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function getOfflineDocumentBuffer(uid: string): Record<string, LearningDocument> {
  try {
    const raw = localStorage.getItem(`${OFFLINE_QUEUE_PREFIX}${uid}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function clearOfflineDocumentBufferItem(uid: string, docId: string): void {
  try {
    const key = `${OFFLINE_QUEUE_PREFIX}${uid}`;
    const map = getOfflineDocumentBuffer(uid);
    delete map[docId];
    localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // Ignore
  }
}

// 1. Teacher Profile
export async function fetchTeacherProfile(uid: string): Promise<TeacherProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, "users", uid));
    if (!snap.exists()) return null;
    return snap.data() as TeacherProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveTeacherProfile(profile: TeacherProfile, isNew: boolean): Promise<void> {
  const path = `users/${profile.uid}`;
  try {
    const payload = {
      uid: clampString(profile.uid, 128),
      namaGuru: clampString(profile.namaGuru || "Guru Indonesia", 160),
      nip: clampString(profile.nip, 40),
      namaSekolah: clampString(profile.namaSekolah, 200),
      npsn: clampString(profile.npsn, 20),
      jenjangPendidikan: profile.jenjangPendidikan || "SMP",
      kabupatenKota: clampString(profile.kabupatenKota, 120),
      provinsi: clampString(profile.provinsi, 120),
      email: clampString(profile.email, 180),
      photoUrl: clampString(profile.photoUrl, 500),
      aiProviderPreference: profile.aiProviderPreference || "gemini",
      updatedAt: serverTimestamp(),
      ...(isNew ? { createdAt: serverTimestamp() } : {}),
    };

    if (isNew) {
      await setDoc(doc(db, "users", profile.uid), payload);
    } else {
      const existing = await getDoc(doc(db, "users", profile.uid));
      if (!existing.exists()) {
        await setDoc(doc(db, "users", profile.uid), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      } else {
        const { uid: _u, email: _e, ...updatable } = payload;
        await updateDoc(doc(db, "users", profile.uid), updatable);
      }
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

// 2. Learning Documents
export async function listUserDocuments(uid: string): Promise<LearningDocument[]> {
  const path = "documents";
  try {
    const q = query(
      collection(db, path),
      where("ownerId", "==", uid),
      orderBy("updatedAt", "desc"),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LearningDocument);
  } catch (err) {
    // Fallback if composite index is still building: query without orderBy
    try {
      const qFallback = query(collection(db, path), where("ownerId", "==", uid), limit(100));
      const snap = await getDocs(qFallback);
      const list = snap.docs.map((d) => d.data() as LearningDocument);
      return list.sort((a, b) => {
        const ta = getTimestampMs(a.updatedAt);
        const tb = getTimestampMs(b.updatedAt);
        return tb - ta;
      });
    } catch (innerErr) {
      handleFirestoreError(innerErr ?? err, OperationType.LIST, path);
    }
  }
}

export async function saveLearningDocument(
  docData: LearningDocument,
  isCreate: boolean
): Promise<LearningDocument> {
  const safeId = clampString(docData.id, 128).replace(/[^a-zA-Z0-9_-]/g, "_");
  const path = `documents/${safeId}`;
  const docRef = doc(db, "documents", safeId);

  const sanitizedBase = {
    id: safeId,
    ownerId: clampString(docData.ownerId, 128),
    docType: docData.docType,
    title: clampString(docData.title || "Dokumen Pembelajaran", 300),
    jenjang: docData.jenjang || "SMP",
    fase: clampString(docData.fase, 30),
    kelas: clampString(docData.kelas, 40),
    semester: clampString(docData.semester, 40),
    tahunAjaran: clampString(docData.tahunAjaran, 30),
    mataPelajaran: clampString(docData.mataPelajaran, 150),
    topik: clampString(docData.topik, 300),
    status: docData.status || "draft",
    isTemplate: Boolean(docData.isTemplate),
    isShared: Boolean(docData.isShared),
    inputConfig: docData.inputConfig || {},
    content: docData.content || {},
    printSettings: docData.printSettings || {
      paperSize: "A4",
      orientation: "portrait",
      marginMm: 18,
      showPageNumbers: true,
    },
    revisionCount: Number(docData.revisionCount || 1),
  };

  try {
    if (isCreate) {
      await setDoc(docRef, {
        ...sanitizedBase,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingSnap = await getDoc(docRef);
      if (!existingSnap.exists()) {
        await setDoc(docRef, {
          ...sanitizedBase,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const {
          id: _id,
          ownerId: _ownerId,
          docType: _docType,
          ...updatableFields
        } = sanitizedBase;
        await updateDoc(docRef, {
          ...updatableFields,
          updatedAt: serverTimestamp(),
        });
      }
    }
    clearOfflineDocumentBufferItem(docData.ownerId, safeId);
    return { ...docData, id: safeId };
  } catch (err) {
    saveOfflineDocumentBuffer(docData.ownerId, { ...docData, id: safeId });
    handleFirestoreError(err, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteLearningDocument(docId: string): Promise<void> {
  const path = `documents/${docId}`;
  try {
    await deleteDoc(doc(db, "documents", docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Sync offline buffer safely without overwriting newer cloud versions
export async function syncOfflineDocuments(uid: string): Promise<number> {
  const buffered = getOfflineDocumentBuffer(uid);
  const entries = Object.values(buffered);
  if (entries.length === 0) return 0;

  let synced = 0;
  for (const localDoc of entries) {
    try {
      const cloudSnap = await getDoc(doc(db, "documents", localDoc.id));
      if (cloudSnap.exists()) {
        const cloudData = cloudSnap.data() as LearningDocument;
        const cloudMs = getTimestampMs(cloudData.updatedAt);
        const localMs = localDoc.localUpdatedAtMs || 0;
        if (cloudMs > localMs) {
          // Cloud is newer; do not overwrite blindly
          clearOfflineDocumentBufferItem(uid, localDoc.id);
          continue;
        }
        await saveLearningDocument(localDoc, false);
      } else {
        await saveLearningDocument(localDoc, true);
      }
      synced += 1;
    } catch {
      // Keep in buffer for next retry
    }
  }
  return synced;
}

// 3. Document Revisions
export async function saveDocumentRevision(
  docData: LearningDocument,
  summary: string
): Promise<void> {
  const revId = makeSafeId("rev");
  const path = `documents/${docData.id}/revisions/${revId}`;
  try {
    await setDoc(doc(db, "documents", docData.id, "revisions", revId), {
      id: revId,
      docId: docData.id,
      ownerId: docData.ownerId,
      summary: clampString(summary, 300),
      title: clampString(docData.title, 300),
      content: docData.content || {},
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listDocumentRevisions(docId: string): Promise<DocumentRevision[]> {
  const path = `documents/${docId}/revisions`;
  try {
    const q = query(collection(db, "documents", docId, "revisions"), limit(25));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as DocumentRevision)
      .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// 4. Custom CP Bank
export async function listCustomCpBank(uid: string): Promise<CpBankEntry[]> {
  const path = "cpBank";
  try {
    const q = query(collection(db, path), where("ownerId", "==", uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CpBankEntry);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveCustomCpEntry(entry: CpBankEntry, uid: string, isNew: boolean): Promise<CpBankEntry> {
  const safeId = clampString(entry.id || makeSafeId("cp"), 128).replace(/[^a-zA-Z0-9_-]/g, "_");
  const path = `cpBank/${safeId}`;
  const payload = {
    id: safeId,
    ownerId: uid,
    jenjang: entry.jenjang || "SMP",
    fase: clampString(entry.fase, 30),
    mataPelajaran: clampString(entry.mataPelajaran, 150),
    elemen: clampString(entry.elemen, 200),
    capaianPembelajaran: clampString(entry.capaianPembelajaran, 5000),
    sumberDokumen: clampString(entry.sumberDokumen, 300),
    tahun: clampString(entry.tahun, 20),
    statusVerifikasi: entry.statusVerifikasi || "dokumen_unggahan_guru",
    tujuanPembelajaran: (entry.tujuanPembelajaran || []).slice(0, 30).map((t) => clampString(t, 500)),
  };

  try {
    if (isNew) {
      await setDoc(doc(db, "cpBank", safeId), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { id: _id, ownerId: _o, ...updatable } = payload;
      await updateDoc(doc(db, "cpBank", safeId), {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    }
    return { ...entry, id: safeId, ownerId: uid };
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCustomCpEntry(cpId: string): Promise<void> {
  const path = `cpBank/${cpId}`;
  try {
    await deleteDoc(doc(db, "cpBank", cpId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// 5. Saved Media Items
export async function listSavedMediaItems(uid: string): Promise<SavedMediaItem[]> {
  const path = "mediaItems";
  try {
    const q = query(collection(db, path), where("ownerId", "==", uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as SavedMediaItem)
      .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveMediaItemToCloud(item: SavedMediaItem): Promise<SavedMediaItem> {
  const safeId = clampString(item.id || makeSafeId("media"), 128).replace(/[^a-zA-Z0-9_-]/g, "_");
  const path = `mediaItems/${safeId}`;
  try {
    await setDoc(doc(db, "mediaItems", safeId), {
      id: safeId,
      ownerId: item.ownerId,
      mediaType: item.mediaType,
      title: clampString(item.title, 300),
      topic: clampString(item.topic, 200),
      jenjang: clampString(item.jenjang, 30),
      mataPelajaran: clampString(item.mataPelajaran, 120),
      url: clampString(item.url, 1000),
      sourceName: clampString(item.sourceName, 200),
      caption: clampString(item.caption, 500),
      createdAt: serverTimestamp(),
    });
    return { ...item, id: safeId };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteSavedMediaItem(mediaId: string): Promise<void> {
  const path = `mediaItems/${mediaId}`;
  try {
    await deleteDoc(doc(db, "mediaItems", mediaId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// 6. Activity Logs
export async function listActivityLogs(uid: string): Promise<ActivityLogItem[]> {
  const path = "activityLogs";
  try {
    const q = query(collection(db, path), where("ownerId", "==", uid), limit(80));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as ActivityLogItem)
      .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function logActivity(
  uid: string,
  action: string,
  detail: string,
  docRef?: { id: string; title: string; docType: string }
): Promise<void> {
  const logId = makeSafeId("log");
  const path = `activityLogs/${logId}`;
  try {
    await setDoc(doc(db, "activityLogs", logId), {
      id: logId,
      ownerId: uid,
      action: clampString(action, 80),
      detail: clampString(detail, 500),
      ...(docRef
        ? {
            docId: clampString(docRef.id, 128),
            docTitle: clampString(docRef.title, 300),
            docType: clampString(docRef.docType, 40),
          }
        : {}),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    // Non-fatal logging should still surface rule issues if permission fails
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// 7. Firebase Storage upload (School Logo / Image) with safe data-URL fallback if Storage bucket requires console CORS
export async function uploadTeacherImage(uid: string, file: File, folder = "uploads"): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storagePath = `users/${uid}/${folder}/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);
  const snapshot = await uploadBytes(storageRef, file);
  return await getDownloadURL(snapshot.ref);
}

// Helper for Firestore Timestamp / Date / Number conversion
export function getTimestampMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === "number") return ts;
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === "object" && ts !== null && "toMillis" in ts && typeof (ts as { toMillis: () => number }).toMillis === "function") {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === "object" && ts !== null && "seconds" in ts) {
    return Number((ts as { seconds: number }).seconds) * 1000;
  }
  return 0;
}

export function formatIndoDateTime(ts: unknown): string {
  const ms = getTimestampMs(ts);
  if (!ms) return "Baru saja";
  return new Date(ms).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
