import React, { useState } from "react";
import { CheckCircle2, FileUp, Plus, Trash2 } from "lucide-react";
import { JENJANG_OPTIONS, OFFICIAL_CP_BANK } from "../data/officialCurriculumData";
import type { CpBankEntry, JenjangPendidikan } from "../types/curriculum";
import { makeSafeId } from "../lib/firestoreService";

interface CpBankViewProps {
  customCpBank: CpBankEntry[];
  onSaveCustomCp: (entry: CpBankEntry) => Promise<void>;
  onDeleteCustomCp: (id: string) => Promise<void>;
}

export const CpBankView: React.FC<CpBankViewProps> = ({
  customCpBank,
  onSaveCustomCp,
  onDeleteCustomCp,
}) => {
  const [filterJenjang, setFilterJenjang] = useState<string>("ALL");
  const [showAddForm, setShowAddForm] = useState(false);

  const [jenjang, setJenjang] = useState<JenjangPendidikan>("SMP");
  const [fase, setFase] = useState("D");
  const [mataPelajaran, setMataPelajaran] = useState("");
  const [elemen, setElemen] = useState("");
  const [sumberDokumen, setSumberDokumen] = useState("Keputusan Kepala BSKAP No. 032/H/KR/2024");
  const [tahun, setTahun] = useState("2024");
  const [cpText, setCpText] = useState("");
  const [tpText, setTpText] = useState("");
  const [saving, setSaving] = useState(false);

  const combined = [...customCpBank, ...OFFICIAL_CP_BANK].filter(
    (c) => filterJenjang === "ALL" || c.jenjang === filterJenjang
  );

  const handleSaveNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mataPelajaran.trim() || !cpText.trim()) return;
    setSaving(true);
    try {
      await onSaveCustomCp({
        id: makeSafeId("cp"),
        jenjang,
        fase,
        mataPelajaran: mataPelajaran.trim(),
        elemen: elemen.trim() || "Elemen Utama",
        capaianPembelajaran: cpText.trim(),
        sumberDokumen: sumberDokumen.trim(),
        tahun: tahun.trim(),
        statusVerifikasi: "dokumen_unggahan_guru",
        tujuanPembelajaran: tpText
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setShowAddForm(false);
      setMataPelajaran("");
      setElemen("");
      setCpText("");
      setTpText("");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Bank Capaian Pembelajaran (CP) &amp; TP</h1>
          <p className="text-sm text-slate-600 mt-1">
            Memuat referensi CP BSKAP terbaru serta entri CP/TP pribadi yang Anda unggah atau tambahkan agar selalu siap digunakan ulang.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddForm(!showAddForm)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Tambah / Perbarui CP
        </button>
      </div>

      {showAddForm && (
        <form onSubmit={handleSaveNew} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <FileUp className="w-4 h-4 text-blue-700" />
            Simpan Entri CP &amp; TP Baru ke Bank Pribadi
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Jenjang</label>
              <select
                value={jenjang}
                onChange={(e) => setJenjang(e.target.value as JenjangPendidikan)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {JENJANG_OPTIONS.map((j) => (
                  <option key={j.value} value={j.value}>
                    {j.value}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fase</label>
              <input
                type="text"
                required
                value={fase}
                onChange={(e) => setFase(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Mata Pelajaran</label>
              <input
                type="text"
                required
                value={mataPelajaran}
                onChange={(e) => setMataPelajaran(e.target.value)}
                placeholder="Contoh: Matematika / Informatika"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Elemen</label>
              <input
                type="text"
                value={elemen}
                onChange={(e) => setElemen(e.target.value)}
                placeholder="Contoh: Pemahaman Konsep"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Sumber Dokumen Resmi</label>
              <input
                type="text"
                value={sumberDokumen}
                onChange={(e) => setSumberDokumen(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tahun</label>
              <input
                type="text"
                value={tahun}
                onChange={(e) => setTahun(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Teks Capaian Pembelajaran (CP)</label>
            <textarea
              rows={3}
              required
              value={cpText}
              onChange={(e) => setCpText(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Daftar Tujuan Pembelajaran (1 baris per TP)
            </label>
            <textarea
              rows={3}
              value={tpText}
              onChange={(e) => setTpText(e.target.value)}
              placeholder="Peserta didik mampu menjelaskan..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-blue-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              {saving ? "Menyimpan..." : "Simpan ke Bank CP"}
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 bg-slate-100 text-slate-700 text-xs font-medium rounded-lg cursor-pointer"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {/* Filter Jenjang */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {["ALL", "PAUD", "SD", "SMP", "SMA", "SMK"].map((j) => (
          <button
            key={j}
            type="button"
            onClick={() => setFilterJenjang(j)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              filterJenjang === j ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"
            }`}
          >
            {j === "ALL" ? "Semua Jenjang" : j}
          </button>
        ))}
      </div>

      {/* Daftar CP */}
      <div className="space-y-4">
        {combined.map((item) => (
          <div key={item.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-blue-700">{item.jenjang}</span>
                  <span aria-hidden="true">·</span>
                  <span>Fase {item.fase}</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.elemen}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {item.statusVerifikasi === "resmi_terverifikasi"
                      ? "Resmi Terverifikasi"
                      : item.statusVerifikasi === "dokumen_unggahan_guru"
                      ? "Dokumen Guru"
                      : "Draf AI"}
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-1">{item.mataPelajaran}</h3>
              </div>

              {!item.isBuiltIn && (
                <button
                  type="button"
                  onClick={() => onDeleteCustomCp(item.id)}
                  className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                  title="Hapus dari Bank Pribadi"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">{item.capaianPembelajaran}</p>
            <p className="text-xs text-slate-500">
              Sumber: {item.sumberDokumen} ({item.tahun})
            </p>

            {item.tujuanPembelajaran?.length > 0 && (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-700">
                <p className="font-semibold text-slate-800 mb-1">Tujuan Pembelajaran Terkait:</p>
                <ul className="list-disc pl-4 space-y-1">
                  {item.tujuanPembelajaran.map((tp, idx) => (
                    <li key={idx}>{tp}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
