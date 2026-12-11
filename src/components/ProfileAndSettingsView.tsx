import React, { useState } from "react";
import { CheckCircle2, Cloud, Save, Server, ShieldCheck } from "lucide-react";
import { JENJANG_OPTIONS } from "../data/officialCurriculumData";
import type { AiProvider, AiStatusInfo, JenjangPendidikan, TeacherProfile } from "../types/curriculum";

interface ProfileViewProps {
  profile: TeacherProfile;
  onSaveProfile: (updated: TeacherProfile) => Promise<void>;
}

export const TeacherProfileView: React.FC<ProfileViewProps> = ({ profile, onSaveProfile }) => {
  const [form, setForm] = useState<TeacherProfile>(profile);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(false);
    try {
      await onSaveProfile(form);
      setSavedMsg(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex items-center gap-4">
        <img
          src={form.photoUrl || "/src/assets/images/avatar_guru_default_1797028198106.jpg"}
          alt={form.namaGuru}
          referrerPolicy="no-referrer"
          className="w-16 h-16 rounded-full object-cover border border-slate-200 shrink-0"
        />
        <div>
          <h1 className="text-xl font-bold text-slate-900">Profil Guru &amp; Satuan Pendidikan</h1>
          <p className="text-xs text-slate-600 mt-1">
            Data ini otomatis disematkan pada bagian Identitas Modul Ajar dan LKPD yang Anda buat.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nama Guru</label>
            <input
              type="text"
              required
              value={form.namaGuru}
              onChange={(e) => setForm({ ...form, namaGuru: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">NIP (Opsional)</label>
            <input
              type="text"
              value={form.nip}
              onChange={(e) => setForm({ ...form, nip: e.target.value })}
              placeholder="198501012010012001"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nama Sekolah</label>
            <input
              type="text"
              value={form.namaSekolah}
              onChange={(e) => setForm({ ...form, namaSekolah: e.target.value })}
              placeholder="SMP Negeri 1 Nusantara"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">NPSN (Opsional)</label>
            <input
              type="text"
              value={form.npsn}
              onChange={(e) => setForm({ ...form, npsn: e.target.value })}
              placeholder="20100001"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Jenjang Pendidikan</label>
            <select
              value={form.jenjangPendidikan}
              onChange={(e) => setForm({ ...form, jenjangPendidikan: e.target.value as JenjangPendidikan })}
              className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {JENJANG_OPTIONS.map((j) => (
                <option key={j.value} value={j.value}>
                  {j.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Kabupaten / Kota</label>
            <input
              type="text"
              value={form.kabupatenKota}
              onChange={(e) => setForm({ ...form, kabupatenKota: e.target.value })}
              placeholder="Contoh: Kota Bandung"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Provinsi</label>
            <input
              type="text"
              value={form.provinsi}
              onChange={(e) => setForm({ ...form, provinsi: e.target.value })}
              placeholder="Contoh: Jawa Barat"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Email Akun</label>
          <input
            type="email"
            disabled
            value={form.email}
            className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg bg-slate-50 text-slate-500"
          />
        </div>

        {savedMsg && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            Profil guru berhasil disimpan permanen ke Cloud Firestore.
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
        >
          <Save className="w-4 h-4" />
          {saving ? "Menyimpan..." : "Simpan Profil Guru"}
        </button>
      </form>
    </div>
  );
};

interface AiSettingsViewProps {
  activeProvider: AiProvider;
  aiStatus: AiStatusInfo;
  onChangeProvider: (p: AiProvider) => Promise<void>;
}

export const AiSettingsView: React.FC<AiSettingsViewProps> = ({
  activeProvider,
  aiStatus,
  onChangeProvider,
}) => {
  return (
    <div className="max-w-3xl space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h1 className="text-xl font-bold text-slate-900">Pengaturan AI &amp; Aplikasi</h1>
        <p className="text-sm text-slate-600 mt-1">
          Pilih mesin kecerdasan buatan utama. Seluruh kunci API dikelola aman di sisi server (Settings &gt; Secrets), tidak pernah disimpan di peramban.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div
          className={`bg-white border rounded-xl p-5 space-y-3 ${
            activeProvider === "gemini" ? "border-blue-600 ring-1 ring-blue-600" : "border-slate-200"
          }`}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Google Gemini AI (Utama)</h2>
            <span className="text-xs font-semibold text-emerald-700">
              {aiStatus.geminiAvailable ? "Aktif" : "Belum Terpasang"}
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Model: <code className="font-mono">{aiStatus.geminiModel}</code>. Gratis digunakan di AI Studio, mendukung penelusuran web resmi (Kemendikdasmen/BSKAP), ekstraksi dokumen CP, dan pembuatan diagram SVG.
          </p>
          <button
            type="button"
            onClick={() => onChangeProvider("gemini")}
            className={`w-full py-2 px-4 text-xs font-semibold rounded-lg cursor-pointer ${
              activeProvider === "gemini"
                ? "bg-blue-700 text-white"
                : "bg-slate-100 text-slate-800 hover:bg-slate-200"
            }`}
          >
            {activeProvider === "gemini" ? "Sedang Dipilih sebagai AI Utama" : "Gunakan Gemini AI"}
          </button>
        </div>

        <div
          className={`bg-white border rounded-xl p-5 space-y-3 ${
            activeProvider === "openai" ? "border-emerald-600 ring-1 ring-emerald-600" : "border-slate-200"
          }`}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">ChatGPT / OpenAI (Alternatif)</h2>
            <span
              className={`text-xs font-semibold ${
                aiStatus.openaiAvailable ? "text-emerald-700" : "text-amber-700"
              }`}
            >
              {aiStatus.openaiAvailable ? "Aktif" : "Perlu Konfigurasi Secret"}
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Model: <code className="font-mono">{aiStatus.openaiModel}</code>. Dikonfigurasi melalui variabel server <code className="font-mono">OPENAI_API_KEY</code>.
          </p>
          <button
            type="button"
            onClick={() => onChangeProvider("openai")}
            className={`w-full py-2 px-4 text-xs font-semibold rounded-lg cursor-pointer ${
              activeProvider === "openai"
                ? "bg-emerald-700 text-white"
                : "bg-slate-100 text-slate-800 hover:bg-slate-200"
            }`}
          >
            {activeProvider === "openai" ? "Sedang Dipilih sebagai AI Aktif" : "Pilih ChatGPT / OpenAI"}
          </button>
        </div>
      </div>

      {/* Petunjuk Konfigurasi Aman di Server */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Server className="w-4 h-4 text-blue-700" />
          Petunjuk Konfigurasi API OpenAI ChatGPT (Opsional)
        </h3>
        <ol className="list-decimal pl-5 text-xs text-slate-700 space-y-1.5 leading-relaxed">
          <li>Buka menu <strong>Settings &gt; Secrets</strong> pada lingkungan AI Studio atau penyedia hosting Anda.</li>
          <li>Tambahkan secret baru bernama <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">OPENAI_API_KEY</code> dengan nilai kunci API dari akun OpenAI Anda.</li>
          <li>Muat ulang aplikasi. Status OpenAI otomatis berubah menjadi <strong>Aktif</strong> tanpa perlu menaruh kunci di browser.</li>
        </ol>
        <div className="pt-2 flex items-center gap-2 text-xs text-emerald-700">
          <ShieldCheck className="w-4 h-4" />
          <span>Penyimpanan Cloud Firestore &amp; Autentikasi Firebase aktif dan terisolasi per akun guru.</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Cloud className="w-4 h-4 text-blue-700" />
          <span>Autosave otomatis aktif dengan penyangga lokal saat koneksi internet terputus.</span>
        </div>
      </div>
    </div>
  );
};
