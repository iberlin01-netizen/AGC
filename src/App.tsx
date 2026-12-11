import { useCallback, useEffect, useRef, useState } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import {
  BookOpen,
  ClipboardList,
  Database,
  FolderOpen,
  History,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  PlaySquare,
  Search,
  Settings,
  User as UserIcon,
  X,
} from "lucide-react";
import { auth } from "./lib/firebase";
import {
  deleteCustomCpEntry,
  deleteLearningDocument,
  deleteSavedMediaItem,
  fetchTeacherProfile,
  listActivityLogs,
  listCustomCpBank,
  listSavedMediaItems,
  listUserDocuments,
  logActivity,
  makeSafeId,
  saveCustomCpEntry,
  saveLearningDocument,
  saveMediaItemToCloud,
  saveOfflineDocumentBuffer,
  saveTeacherProfile,
  syncOfflineDocuments,
} from "./lib/firestoreService";
import type {
  ActivityLogItem,
  AiProvider,
  AiStatusInfo,
  CpBankEntry,
  EmbeddedMediaAttachment,
  JenjangPendidikan,
  LearningDocument,
  NavMenuId,
  SaveStatus,
  SavedMediaItem,
  TeacherProfile,
  VideoRecommendation,
} from "./types/curriculum";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { AuthScreen } from "./components/AuthScreen";
import { DashboardView } from "./components/DashboardView";
import { GeneratorWorkspace } from "./components/GeneratorWorkspace";
import { DocumentEditor } from "./components/DocumentEditor";
import { MaterialFinderView } from "./components/MaterialFinderView";
import { VideoRecommendationsView } from "./components/VideoRecommendationsView";
import { MediaGalleryView } from "./components/MediaGalleryView";
import { CpBankView } from "./components/CpBankView";
import {
  ActivityHistoryView,
  DocumentsLibraryView,
  TemplatesBankView,
} from "./components/DocumentsAndTemplatesView";
import { AiAssistantView } from "./components/AiAssistantView";
import { AiSettingsView, TeacherProfileView } from "./components/ProfileAndSettingsView";

const NAV_ITEMS: Array<{
  id: NavMenuId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "buat_modul", label: "Buat Modul Ajar", icon: BookOpen },
  { id: "buat_lkpd", label: "Buat LKPD", icon: ClipboardList },
  { id: "buat_paket", label: "Modul Ajar + LKPD", icon: Layers },
  { id: "cari_materi", label: "Cari Materi AI", icon: Search },
  { id: "video_pembelajaran", label: "Video Pembelajaran", icon: PlaySquare },
  { id: "galeri_media", label: "Galeri Media Ajar", icon: ImageIcon },
  { id: "bank_cp_tp", label: "Bank CP dan TP", icon: Database },
  { id: "dokumen_saya", label: "Dokumen Saya", icon: FolderOpen },
  { id: "template_pembelajaran", label: "Template Pembelajaran", icon: Layers },
  { id: "riwayat_aktivitas", label: "Riwayat Aktivitas", icon: History },
  { id: "ai_assistant", label: "AI Assistant", icon: MessageSquareText },
  { id: "profil_guru", label: "Profil Guru", icon: UserIcon },
  { id: "pengaturan_ai", label: "Pengaturan AI", icon: Settings },
];

function MainApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [registrationDraft, setRegistrationDraft] = useState<{
    namaGuru: string;
    namaSekolah: string;
    jenjangPendidikan: JenjangPendidikan;
  } | null>(null);

  const [profile, setProfile] = useState<TeacherProfile | null>(null);
  const [documents, setDocuments] = useState<LearningDocument[]>([]);
  const [customCpBank, setCustomCpBank] = useState<CpBankEntry[]>([]);
  const [savedMedia, setSavedMedia] = useState<SavedMediaItem[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogItem[]>([]);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  const [activeMenu, setActiveMenu] = useState<NavMenuId>("dashboard");
  const [editingDoc, setEditingDoc] = useState<LearningDocument | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [aiStatus, setAiStatus] = useState<AiStatusInfo>({
    geminiAvailable: true,
    openaiAvailable: false,
    geminiModel: "gemini-4-hydrogen",
    openaiModel: "gpt-4o-mini",
  });
  const [activeProvider, setActiveProvider] = useState<AiProvider>("gemini");

  const autosaveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    fetch("/api/ai/status")
      .then((r) => r.json())
      .then((d) => setAiStatus(d))
      .catch(() => {});
  }, []);

  const loadUserWorkspace = useCallback(
    async (firebaseUser: User) => {
      setLoadingWorkspace(true);
      try {
        let prof = await fetchTeacherProfile(firebaseUser.uid);
        if (!prof) {
          prof = {
            uid: firebaseUser.uid,
            namaGuru:
              registrationDraft?.namaGuru ||
              firebaseUser.displayName ||
              firebaseUser.email?.split("@")[0] ||
              "Guru Indonesia",
            nip: "",
            namaSekolah: registrationDraft?.namaSekolah || "",
            npsn: "",
            jenjangPendidikan: registrationDraft?.jenjangPendidikan || "SMP",
            kabupatenKota: "",
            provinsi: "",
            email: firebaseUser.email || "",
            photoUrl: firebaseUser.photoURL || "",
            aiProviderPreference: "gemini",
          };
          await saveTeacherProfile(prof, true);
        }
        setProfile(prof);
        setActiveProvider(prof.aiProviderPreference || "gemini");

        // Sinkronkan cache lokal bila ada pekerjaan tertunda saat offline
        await syncOfflineDocuments(firebaseUser.uid);

        const [docs, cps, media, logs] = await Promise.all([
          listUserDocuments(firebaseUser.uid),
          listCustomCpBank(firebaseUser.uid),
          listSavedMediaItems(firebaseUser.uid),
          listActivityLogs(firebaseUser.uid),
        ]);
        setDocuments(docs);
        setCustomCpBank(cps);
        setSavedMedia(media);
        setActivityLogs(logs);
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [registrationDraft]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setAuthReady(true);
      if (u && u.emailVerified) {
        await loadUserWorkspace(u);
      } else {
        setProfile(null);
        setDocuments([]);
      }
    });
    return unsub;
  }, [loadUserWorkspace]);

  // Sinkronisasi otomatis saat internet kembali online
  useEffect(() => {
    const handleOnline = async () => {
      if (user?.uid && user.emailVerified) {
        const syncedCount = await syncOfflineDocuments(user.uid);
        if (syncedCount > 0) {
          const freshDocs = await listUserDocuments(user.uid);
          setDocuments(freshDocs);
          setSaveStatus("saved");
        }
      }
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [user]);

  const handleDocumentCreated = async (newDoc: LearningDocument) => {
    if (!user) return;
    setSaveStatus("saving");
    const saved = await saveLearningDocument(newDoc, true);
    setDocuments((prev) => [saved, ...prev]);
    setEditingDoc(saved);
    setSaveStatus("saved");
    await logActivity(user.uid, "Membuat Dokumen Baru", `${saved.title} (${saved.docType})`, {
      id: saved.id,
      title: saved.title,
      docType: saved.docType,
    });
    const logs = await listActivityLogs(user.uid);
    setActivityLogs(logs);
  };

  // Debounced autosave ke Cloud Firestore + fallback cache lokal
  const handleChangeEditingDoc = (updated: LearningDocument) => {
    setEditingDoc(updated);
    setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));

    if (!user) return;
    saveOfflineDocumentBuffer(user.uid, updated);
    setSaveStatus(navigator.onLine ? "saving" : "offline_cached");

    if (autosaveTimerRef.current) {
      window.clearTimeout(autosaveTimerRef.current);
    }

    autosaveTimerRef.current = window.setTimeout(async () => {
      if (!navigator.onLine) {
        setSaveStatus("offline_cached");
        return;
      }
      try {
        await saveLearningDocument(updated, false);
        setSaveStatus("saved");
      } catch {
        setSaveStatus("error");
      }
    }, 1200);
  };

  const handleForceSaveDoc = async (docToSave: LearningDocument) => {
    if (!user) return;
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    setSaveStatus("saving");
    try {
      await saveLearningDocument(docToSave, false);
      setSaveStatus("saved");
      await logActivity(user.uid, "Menyimpan Perubahan", docToSave.title, {
        id: docToSave.id,
        title: docToSave.title,
        docType: docToSave.docType,
      });
    } catch {
      setSaveStatus("error");
    }
  };

  const handleAttachMediaToActiveDoc = (
    attachment: EmbeddedMediaAttachment,
    target: "modul" | "lkpd"
  ) => {
    if (!editingDoc) return;
    const prevList = editingDoc.content.attachments || [];
    const updated: LearningDocument = {
      ...editingDoc,
      content: {
        ...editingDoc.content,
        attachments: [...prevList, { ...attachment, targetSection: target }],
      },
    };
    handleChangeEditingDoc(updated);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-600">
        Memuat ruang kerja GURU CERDAS AI...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onRegistrationProfileDraft={setRegistrationDraft} />;
  }

  if (!user.emailVerified) {
    return (
      <AuthScreen
        unverifiedUserEmail={user.email}
        onRefreshVerification={async () => {
          await user.reload();
          if (auth.currentUser?.emailVerified) {
            await loadUserWorkspace(auth.currentUser);
          }
        }}
        onSignOut={async () => {
          await signOut(auth);
        }}
      />
    );
  }

  if (loadingWorkspace || !profile) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-blue-700 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-700">Menyiapkan dokumen dan profil Anda...</p>
        </div>
      </div>
    );
  }

  const navigateTo = (menu: NavMenuId) => {
    setEditingDoc(null);
    setActiveMenu(menu);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar Desktop */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-700 text-white flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4" />
          </div>
          <span className="font-bold text-slate-900 text-base tracking-tight whitespace-nowrap">
            GURU CERDAS AI
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = !editingDoc && activeMenu === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs font-medium rounded-lg transition-colors cursor-pointer text-left ${
                  active
                    ? "bg-blue-50 text-blue-800 font-semibold"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-2">
          <div className="flex items-center gap-2.5 px-2 py-1">
            <img
              src={profile.photoUrl || "/src/assets/images/avatar_guru_default_1797028198106.jpg"}
              alt={profile.namaGuru}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">{profile.namaGuru}</p>
              <p className="text-[11px] text-slate-500 truncate">{profile.jenjangPendidikan}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Keluar Akun
          </button>
        </div>
      </aside>

      {/* Drawer Navigasi Mobile */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col z-10">
            <div className="px-4 py-4 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-slate-900 text-base">GURU CERDAS AI</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = !editingDoc && activeMenu === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-3 text-sm font-medium rounded-lg text-left ${
                      active ? "bg-blue-50 text-blue-800 font-semibold" : "text-slate-700"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="w-full flex items-center gap-2 px-3 py-2.5 text-sm font-medium text-red-700"
              >
                <LogOut className="w-4 h-4" />
                Keluar Akun
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Area Utama Konten */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Ringkas (Mobile & Konteks Aktif) */}
        <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-700 cursor-pointer"
              aria-label="Buka Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-semibold text-slate-800 truncate">
              {editingDoc
                ? `Editor Dokumen: ${editingDoc.title}`
                : NAV_ITEMS.find((i) => i.id === activeMenu)?.label || "Dashboard"}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {editingDoc && (
              <button
                type="button"
                onClick={() => setEditingDoc(null)}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap cursor-pointer"
              >
                Tutup Editor
              </button>
            )}
            <button
              type="button"
              onClick={() => navigateTo("buat_paket")}
              className="px-3.5 py-1.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer"
            >
              + Buat Perangkat Ajar
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          {editingDoc ? (
            <DocumentEditor
              document={editingDoc}
              saveStatus={saveStatus}
              onChangeDocument={handleChangeEditingDoc}
              onForceSave={handleForceSaveDoc}
              onSaveAsTemplate={async (docToSave) => {
                const tpl: LearningDocument = {
                  ...docToSave,
                  id: makeSafeId("tpl"),
                  isTemplate: true,
                  title: `Template: ${docToSave.title}`,
                };
                const saved = await saveLearningDocument(tpl, true);
                setDocuments((prev) => [saved, ...prev]);
                await logActivity(user.uid, "Menyimpan Template", saved.title);
              }}
              onBack={() => setEditingDoc(null)}
              onOpenMediaPicker={() => navigateTo("galeri_media")}
            />
          ) : (
            <>
              {activeMenu === "dashboard" && (
                <DashboardView
                  profile={profile}
                  documents={documents}
                  onNavigate={navigateTo}
                  onOpenDocument={(d) => setEditingDoc(d)}
                />
              )}

              {(activeMenu === "buat_modul" ||
                activeMenu === "buat_lkpd" ||
                activeMenu === "buat_paket") && (
                <GeneratorWorkspace
                  mode={activeMenu}
                  profile={profile}
                  customCpBank={customCpBank}
                  aiStatus={aiStatus}
                  activeProvider={activeProvider}
                  onChangeProvider={setActiveProvider}
                  onSaveCustomCp={async (entry) => {
                    const saved = await saveCustomCpEntry(entry, user.uid, true);
                    setCustomCpBank((prev) => [saved, ...prev]);
                  }}
                  onDocumentCreated={handleDocumentCreated}
                />
              )}

              {activeMenu === "cari_materi" && (
                <MaterialFinderView
                  profile={profile}
                  activeProvider={activeProvider}
                  onSaveMaterialDoc={async (matDoc) => {
                    const saved = await saveLearningDocument(matDoc, true);
                    setDocuments((prev) => [saved, ...prev]);
                    await logActivity(user.uid, "Menyimpan Materi AI", saved.title);
                  }}
                />
              )}

              {activeMenu === "video_pembelajaran" && (
                <VideoRecommendationsView
                  defaultJenjang={profile.jenjangPendidikan}
                  activeDocument={documents[0] || null}
                  onAttachToDocument={(att, target) => {
                    const targetDoc = documents[0];
                    if (!targetDoc) return;
                    const updated: LearningDocument = {
                      ...targetDoc,
                      content: {
                        ...targetDoc.content,
                        attachments: [...(targetDoc.content.attachments || []), { ...att, targetSection: target }],
                      },
                    };
                    setEditingDoc(updated);
                    void saveLearningDocument(updated, false);
                  }}
                  onSaveToMediaGallery={async (v: VideoRecommendation, topic, jenjang, mapel) => {
                    const saved = await saveMediaItemToCloud({
                      id: makeSafeId("media"),
                      ownerId: user.uid,
                      mediaType: "video",
                      title: v.title,
                      topic,
                      jenjang,
                      mataPelajaran: mapel,
                      url: v.url,
                      sourceName: v.channelName,
                      caption: v.description,
                    });
                    setSavedMedia((prev) => [saved, ...prev]);
                  }}
                />
              )}

              {activeMenu === "galeri_media" && (
                <MediaGalleryView
                  profile={profile}
                  savedMedia={savedMedia}
                  activeDocument={documents[0] || null}
                  onSaveMedia={async (item) => {
                    const saved = await saveMediaItemToCloud(item);
                    setSavedMedia((prev) => [saved, ...prev]);
                  }}
                  onDeleteMedia={async (id) => {
                    await deleteSavedMediaItem(id);
                    setSavedMedia((prev) => prev.filter((m) => m.id !== id));
                  }}
                  onAttachToDocument={(att, target) => {
                    const targetDoc = documents[0];
                    if (!targetDoc) return;
                    const updated: LearningDocument = {
                      ...targetDoc,
                      content: {
                        ...targetDoc.content,
                        attachments: [...(targetDoc.content.attachments || []), { ...att, targetSection: target }],
                      },
                    };
                    setEditingDoc(updated);
                    void saveLearningDocument(updated, false);
                  }}
                />
              )}

              {activeMenu === "bank_cp_tp" && (
                <CpBankView
                  customCpBank={customCpBank}
                  onSaveCustomCp={async (entry) => {
                    const saved = await saveCustomCpEntry(entry, user.uid, true);
                    setCustomCpBank((prev) => [saved, ...prev]);
                    await logActivity(user.uid, "Menambah Bank CP", `${saved.mataPelajaran} (${saved.jenjang})`);
                  }}
                  onDeleteCustomCp={async (id) => {
                    await deleteCustomCpEntry(id);
                    setCustomCpBank((prev) => prev.filter((c) => c.id !== id));
                  }}
                />
              )}

              {activeMenu === "dokumen_saya" && (
                <DocumentsLibraryView
                  documents={documents}
                  onOpenDocument={(d) => setEditingDoc(d)}
                  onDuplicateDocument={async (d) => {
                    const copy: LearningDocument = {
                      ...d,
                      id: makeSafeId("doc"),
                      title: `${d.title} (Salinan)`,
                      status: "draft",
                      isTemplate: false,
                    };
                    const saved = await saveLearningDocument(copy, true);
                    setDocuments((prev) => [saved, ...prev]);
                    await logActivity(user.uid, "Menduplikasi Dokumen", saved.title);
                  }}
                  onArchiveDocument={async (d) => {
                    const nextStatus = d.status === "archived" ? "draft" : "archived";
                    const updated: LearningDocument = { ...d, status: nextStatus };
                    await saveLearningDocument(updated, false);
                    setDocuments((prev) => prev.map((item) => (item.id === d.id ? updated : item)));
                  }}
                  onDeleteDocument={async (docId) => {
                    await deleteLearningDocument(docId);
                    setDocuments((prev) => prev.filter((d) => d.id !== docId));
                    await logActivity(user.uid, "Menghapus Dokumen", docId);
                  }}
                  onRestoreBackup={async (restoredList) => {
                    for (const item of restoredList) {
                      const safeCopy: LearningDocument = {
                        ...item,
                        id: makeSafeId("doc"),
                        ownerId: user.uid,
                      };
                      await saveLearningDocument(safeCopy, true);
                    }
                    const fresh = await listUserDocuments(user.uid);
                    setDocuments(fresh);
                  }}
                />
              )}

              {activeMenu === "template_pembelajaran" && (
                <TemplatesBankView
                  profile={profile}
                  userTemplates={documents.filter((d) => d.isTemplate)}
                  onUseTemplate={handleDocumentCreated}
                />
              )}

              {activeMenu === "riwayat_aktivitas" && <ActivityHistoryView logs={activityLogs} />}

              {activeMenu === "ai_assistant" && (
                <AiAssistantView
                  activeDocument={documents[0] || null}
                  activeProvider={activeProvider}
                  aiStatus={aiStatus}
                  onChangeProvider={setActiveProvider}
                />
              )}

              {activeMenu === "profil_guru" && (
                <TeacherProfileView
                  profile={profile}
                  onSaveProfile={async (updated) => {
                    await saveTeacherProfile(updated, false);
                    setProfile(updated);
                  }}
                />
              )}

              {activeMenu === "pengaturan_ai" && (
                <AiSettingsView
                  activeProvider={activeProvider}
                  aiStatus={aiStatus}
                  onChangeProvider={async (p) => {
                    setActiveProvider(p);
                    const updated = { ...profile, aiProviderPreference: p };
                    setProfile(updated);
                    await saveTeacherProfile(updated, false);
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
