import React, { useState } from "react";
import { BookmarkCheck, ExternalLink, Loader2, Save, Search, ShieldCheck } from "lucide-react";
import { JENJANG_OPTIONS } from "../data/officialCurriculumData";
import type {
  AiProvider,
  JenjangPendidikan,
  LearningDocument,
  TeacherProfile,
  VerifiedSource,
} from "../types/curriculum";
import { makeSafeId } from "../lib/firestoreService";

interface MaterialFinderViewProps {
  profile: TeacherProfile;
  activeProvider: AiProvider;
  onSaveMaterialDoc: (doc: LearningDocument) => Promise<void>;
}

interface MaterialResult {
  judulMateri?: string;
  penjelasanSesuaiJenjang?: string;
  rangkumanMateri?: string;
  contohKehidupanSehariHari?: string[];
  contohPenerapan?: string[];
  bahanBacaanSiswa?: string;
  kerangkaPresentasi?: Array<{ slide: number; judul: string; poin: string[] }>;
  keterkaitanCpTp?: string;
  materiTambahan?: string[];
}

export const MaterialFinderView: React.FC<MaterialFinderViewProps> = ({
  profile,
  activeProvider,
  onSaveMaterialDoc,
}) => {
  const [queryText, setQueryText] = useState("");
  const [jenjang, setJenjang] = useState<JenjangPendidikan>(profile.jenjangPendidikan || "SMP");
  const [mataPelajaran, setMataPelajaran] = useState("IPA");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [result, setResult] = useState<MaterialResult | null>(null);
  const [verifiedSources, setVerifiedSources] = useState<VerifiedSource[]>([]);
  const [groundingNote, setGroundingNote] = useState<string | null>(null);
  const [accessedDate, setAccessedDate] = useState<string>("");

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryText.trim()) return;
    setLoading(true);
    setErrorMsg(null);
    setSavedNotice(false);
    try {
      const resp = await fetch("/api/ai/search-material", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: queryText.trim(),
          jenjang,
          mataPelajaran,
          provider: activeProvider,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || "Gagal mencari materi.");
      setResult(json.data);
      setVerifiedSources(json.verifiedSources || []);
      setGroundingNote(json.groundingNote || null);
      setAccessedDate(json.accessedDate || "");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Terjadi kesalahan pencarian.");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveToCloud = async () => {
    if (!result) return;
    setSaving(true);
    try {
      const doc: LearningDocument = {
        id: makeSafeId("materi"),
        ownerId: profile.uid,
        docType: "materi",
        title: result.judulMateri || `Materi: ${queryText}`,
        jenjang,
        fase: jenjang === "SD" ? "B" : jenjang === "SMP" ? "D" : jenjang === "PAUD" ? "Fondasi" : "E",
        kelas: "-",
        semester: "-",
        tahunAjaran: "2026/2027",
        mataPelajaran,
        topik: queryText,
        status: "final",
        isTemplate: false,
        isShared: false,
        inputConfig: {
          jenjang,
          fase: "D",
          kelas: "-",
          semester: "Ganjil",
          tahunAjaran: "2026/2027",
          mataPelajaran,
          topik: queryText,
          alokasiWaktu: "-",
          jumlahPertemuan: 1,
          modelPembelajaran: "-",
          pendekatanPembelajaran: "Pembelajaran Mendalam",
          karakteristikSiswa: "-",
          saranaPrasarana: "-",
          jumlahSiswa: 30,
          kondisiLingkungan: "-",
        },
        content: {
          materiRingkas: {
            ...result,
            verifiedSources,
            accessedDate,
          },
        },
        printSettings: { paperSize: "A4", orientation: "portrait", marginMm: 18, showPageNumbers: true },
        revisionCount: 1,
      };
      await onSaveMaterialDoc(doc);
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h1 className="text-xl font-bold text-slate-900">AI Pencari Materi Pembelajaran</h1>
        <p className="text-sm text-slate-600 mt-1">
          Cari materi dari rujukan pendidikan resmi (Kemendikdasmen, BSKAP, Rumah Pendidikan) lengkap dengan rangkuman, contoh nyata, bahan bacaan siswa, dan kerangka presentasi.
        </p>

        <form onSubmit={handleSearch} className="mt-5 grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-700 mb-1">Topik atau Pertanyaan Materi</label>
            <input
              type="text"
              required
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Contoh: Fotosintesis, Hukum Newton, Teks Berita"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Jenjang</label>
            <select
              value={jenjang}
              onChange={(e) => setJenjang(e.target.value as JenjangPendidikan)}
              className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {JENJANG_OPTIONS.map((j) => (
                <option key={j.value} value={j.value}>
                  {j.value}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">Mata Pelajaran</label>
            <input
              type="text"
              value={mataPelajaran}
              onChange={(e) => setMataPelajaran(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              Cari
            </button>
          </div>
        </form>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-800">{errorMsg}</div>
      )}

      {result && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-emerald-700">
                Disusun oleh AI · Tanggal Akses: {accessedDate || "Hari ini"}
              </p>
              <h2 className="text-xl font-bold text-slate-900 mt-1">{result.judulMateri || queryText}</h2>
            </div>
            <button
              type="button"
              disabled={saving || savedNotice}
              onClick={handleSaveToCloud}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-70 text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
            >
              {savedNotice ? <BookmarkCheck className="w-4 h-4" /> : <Save className="w-4 h-4" />}
              {savedNotice ? "Tersimpan di Dokumen Saya" : saving ? "Menyimpan..." : "Simpan Materi ke Dokumen"}
            </button>
          </div>

          {groundingNote && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-900">
              {groundingNote}
            </div>
          )}

          {/* Sumber Terverifikasi vs Saran AI */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Sumber Web Terverifikasi (Hasil Penelusuran Langsung)
            </h3>
            {verifiedSources.length === 0 ? (
              <p className="text-xs text-slate-500">
                Tidak ada tautan web langsung yang dikembalikan untuk kueri ini. Penjelasan di bawah merupakan sintesis AI untuk ditinjau guru.
              </p>
            ) : (
              <ul className="space-y-2">
                {verifiedSources.map((src, i) => (
                  <li key={i} className="text-xs flex items-center justify-between gap-3 border-b border-slate-100 pb-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{src.title}</p>
                      <p className="text-slate-500 truncate">{src.uri} · Diakses {src.accessedDate}</p>
                    </div>
                    <a
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-blue-700 font-semibold hover:underline shrink-0"
                    >
                      Buka <ExternalLink className="w-3 h-3" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <h3 className="text-sm font-bold text-blue-800">Penjelasan Sesuai Jenjang {jenjang}</h3>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {result.penjelasanSesuaiJenjang}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <h3 className="text-sm font-bold text-blue-800">Rangkuman Materi &amp; Keterkaitan CP/TP</h3>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{result.rangkumanMateri}</p>
              <div className="pt-2 border-t border-slate-100 text-xs text-slate-600">
                <strong>Keterkaitan CP &amp; TP:</strong> {result.keterkaitanCpTp}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <h3 className="text-sm font-bold text-blue-800">Contoh dalam Kehidupan Sehari-hari &amp; Penerapan</h3>
              <ul className="list-disc pl-5 text-sm text-slate-700 space-y-1.5">
                {result.contohKehidupanSehariHari?.map((c, i) => <li key={i}>{c}</li>)}
                {result.contohPenerapan?.map((c, i) => <li key={`p-${i}`}>{c}</li>)}
              </ul>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <h3 className="text-sm font-bold text-blue-800">Bahan Bacaan Peserta Didik</h3>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{result.bahanBacaanSiswa}</p>
            </div>
          </div>

          {result.kerangkaPresentasi && result.kerangkaPresentasi.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <h3 className="text-sm font-bold text-blue-800">Kerangka Materi Presentasi (Slide Mengajar)</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {result.kerangkaPresentasi.map((s) => (
                  <div key={s.slide} className="border border-slate-200 rounded-lg p-3.5 bg-slate-50">
                    <p className="text-xs font-bold text-blue-700">Slide {s.slide}: {s.judul}</p>
                    <ul className="list-disc pl-4 text-xs text-slate-700 mt-1.5 space-y-1">
                      {s.poin?.map((p, idx) => <li key={idx}>{p}</li>)}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
