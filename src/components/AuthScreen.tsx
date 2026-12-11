import React, { useState } from "react";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from "firebase/auth";
import { BookOpen, CheckCircle2, KeyRound, Mail, ShieldCheck, UserPlus } from "lucide-react";
import { auth, googleProvider } from "../lib/firebase";
import { JENJANG_OPTIONS } from "../data/officialCurriculumData";
import type { JenjangPendidikan } from "../types/curriculum";

interface AuthScreenProps {
  unverifiedUserEmail?: string | null;
  onRefreshVerification?: () => Promise<void>;
  onSignOut?: () => Promise<void>;
  onRegistrationProfileDraft?: (draft: {
    namaGuru: string;
    namaSekolah: string;
    jenjangPendidikan: JenjangPendidikan;
  }) => void;
}

type AuthMode = "login" | "register" | "reset";

export const AuthScreen: React.FC<AuthScreenProps> = ({
  unverifiedUserEmail,
  onRefreshVerification,
  onSignOut,
  onRegistrationProfileDraft,
}) => {
  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [namaGuru, setNamaGuru] = useState("");
  const [namaSekolah, setNamaSekolah] = useState("");
  const [jenjang, setJenjang] = useState<JenjangPendidikan>("SMP");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const mapAuthError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("auth/operation-not-allowed")) {
      return "Login Email/Kata Sandi belum diaktifkan di Firebase Console proyek ini. Silakan gunakan tombol 'Masuk dengan Google' di bawah agar dapat langsung menggunakan aplikasi, atau aktifkan penyedia Email/Password di Firebase Console > Authentication > Sign-in method.";
    }
    if (msg.includes("auth/invalid-credential") || msg.includes("auth/wrong-password") || msg.includes("auth/user-not-found")) {
      return "Email atau kata sandi tidak sesuai. Periksa kembali atau gunakan fitur Lupa Kata Sandi.";
    }
    if (msg.includes("auth/email-already-in-use")) {
      return "Email tersebut sudah terdaftar. Silakan masuk menggunakan akun Anda.";
    }
    if (msg.includes("auth/weak-password")) {
      return "Kata sandi minimal 6 karakter.";
    }
    if (msg.includes("auth/popup-closed-by-user")) {
      return "Jendela login Google ditutup sebelum proses selesai.";
    }
    return msg;
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      if (mode === "login") {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      } else if (mode === "register") {
        if (!namaGuru.trim()) {
          setErrorMsg("Nama lengkap guru wajib diisi.");
          setLoading(false);
          return;
        }
        onRegistrationProfileDraft?.({
          namaGuru: namaGuru.trim(),
          namaSekolah: namaSekolah.trim(),
          jenjangPendidikan: jenjang,
        });
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: namaGuru.trim() });
        await sendEmailVerification(cred.user);
        setInfoMsg("Akun berhasil dibuat. Tautan verifikasi telah dikirim ke email Anda.");
      } else {
        await sendPasswordResetEmail(auth, email.trim());
        setInfoMsg("Tautan atur ulang kata sandi telah dikirim ke alamat email Anda.");
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  if (unverifiedUserEmail) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8">
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center mb-5">
            <Mail className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 mb-2">Verifikasi Email Akun Guru</h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-5">
            Untuk menjaga keamanan ruang penyimpanan pribadi di Cloud Firestore, silakan klik tautan verifikasi yang kami kirim ke{" "}
            <span className="font-semibold text-slate-900">{unverifiedUserEmail}</span>.
          </p>
          {infoMsg && (
            <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
              {infoMsg}
            </div>
          )}
          <div className="space-y-3">
            <button
              type="button"
              onClick={async () => {
                await onRefreshVerification?.();
              }}
              className="w-full py-3 px-4 bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
            >
              Saya Sudah Verifikasi Email
            </button>
            <button
              type="button"
              onClick={async () => {
                if (auth.currentUser) {
                  await sendEmailVerification(auth.currentUser);
                  setInfoMsg("Email verifikasi baru telah dikirim.");
                }
              }}
              className="w-full py-2.5 px-4 bg-white border border-slate-200 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Kirim Ulang Tautan Verifikasi
            </button>
            <button
              type="button"
              onClick={async () => {
                await onSignOut?.();
              }}
              className="w-full py-2.5 px-4 text-slate-500 text-xs font-medium hover:text-slate-800 cursor-pointer"
            >
              Keluar / Masuk dengan Akun Google
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Kolom Kiri: Presentasi Domain Pendidikan Indonesia */}
      <div className="lg:w-1/2 relative bg-slate-900 text-white flex flex-col justify-between p-8 lg:p-12 overflow-hidden">
        <img
          src="/src/assets/images/hero_classroom_indonesia_1797028196795.jpg"
          alt="Ruang kelas dan perangkat ajar guru Indonesia"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-900/75 to-blue-950/60" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center">
            <BookOpen className="w-5 h-5 text-white" />
          </div>
          <span className="text-lg font-bold tracking-tight">GURU CERDAS AI</span>
        </div>

        <div className="relative z-10 my-10 lg:my-0 max-w-xl">
          <p className="text-xs font-medium text-emerald-300 mb-3">
            Asisten Digital Guru Indonesia · Kurikulum Nasional &amp; Pembelajaran Mendalam
          </p>
          <h1 className="text-3xl lg:text-4xl font-bold leading-tight text-balance mb-4">
            Susun Modul Ajar, LKPD, dan Media Pembelajaran dalam Hitungan Menit
          </h1>
          <p className="text-sm lg:text-base text-slate-200 leading-relaxed mb-8">
            Analisis Capaian Pembelajaran (CP), rumuskan Tujuan Pembelajaran (TP), rancang pengalaman belajar Berkesadaran, Bermakna, dan Menggembirakan, lalu ekspor ke DOCX dan PDF siap cetak.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-slate-200">
            <div className="flex items-start gap-2.5 bg-white/10 backdrop-blur-sm rounded-lg p-3.5 border border-white/10">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>Penyimpanan otomatis permanen per akun di Cloud Firestore</span>
            </div>
            <div className="flex items-start gap-2.5 bg-white/10 backdrop-blur-sm rounded-lg p-3.5 border border-white/10">
              <ShieldCheck className="w-4 h-4 text-blue-300 shrink-0 mt-0.5" />
              <span>AI utama Gemini gratis + dukungan opsional ChatGPT/OpenAI</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-300">
          Dukungan Jenjang PAUD, SD, SMP, SMA, hingga SMK · Format A4 &amp; F4/Folio
        </div>
      </div>

      {/* Kolom Kanan: Formulir Login / Registrasi / Lupa Kata Sandi */}
      <div className="lg:w-1/2 flex items-center justify-center p-6 sm:p-10 lg:p-16">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <div className="mb-6">
            <h2 className="text-2xl font-bold text-slate-900">
              {mode === "login"
                ? "Masuk ke Ruang Kerja Guru"
                : mode === "register"
                ? "Registrasi Akun Guru"
                : "Atur Ulang Kata Sandi"}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              {mode === "login"
                ? "Seluruh Modul Ajar dan LKPD tersimpan aman di ruang pribadi Anda."
                : mode === "register"
                ? "Buat akun pribadi untuk mulai menyusun perangkat ajar otomatis."
                : "Masukkan email akun Anda untuk menerima tautan pemulihan."}
            </p>
          </div>

          {/* Tombol Utama: Google Sign-In */}
          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleLogin}
            className="w-full py-3 px-4 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white font-semibold text-sm rounded-lg transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            Masuk Cepat dengan Akun Google / belajar.id
          </button>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-white px-3 text-slate-500">atau gunakan email &amp; kata sandi</span>
            </div>
          </div>

          {/* Segmented Tabs Mode */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg mb-5">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === "login" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === "register" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Daftar Akun
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("reset");
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === "reset" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Lupa Sandi
            </button>
          </div>

          {errorMsg && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs leading-relaxed">
              {errorMsg}
            </div>
          )}
          {infoMsg && (
            <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs leading-relaxed">
              {infoMsg}
            </div>
          )}

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            {mode === "register" && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nama Lengkap Guru</label>
                  <input
                    type="text"
                    required
                    value={namaGuru}
                    onChange={(e) => setNamaGuru(e.target.value)}
                    placeholder="Contoh: Ibu Siti Aminah, S.Pd."
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Nama Sekolah</label>
                    <input
                      type="text"
                      value={namaSekolah}
                      onChange={(e) => setNamaSekolah(e.target.value)}
                      placeholder="SMP Negeri 1 ..."
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Jenjang</label>
                    <select
                      value={jenjang}
                      onChange={(e) => setJenjang(e.target.value as JenjangPendidikan)}
                      className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      {JENJANG_OPTIONS.map((j) => (
                        <option key={j.value} value={j.value}>
                          {j.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Alamat Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@guru.smp.belajar.id"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {mode !== "reset" && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Kata Sandi</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {mode === "login" && (
                <>
                  <KeyRound className="w-4 h-4" />
                  {loading ? "Memproses..." : "Masuk dengan Email"}
                </>
              )}
              {mode === "register" && (
                <>
                  <UserPlus className="w-4 h-4" />
                  {loading ? "Mendaftarkan..." : "Buat Akun Guru"}
                </>
              )}
              {mode === "reset" && (
                <>
                  <Mail className="w-4 h-4" />
                  {loading ? "Mengirim..." : "Kirim Tautan Atur Ulang"}
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
