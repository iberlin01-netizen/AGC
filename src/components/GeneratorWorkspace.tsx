import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Database,
  FileUp,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  DEFAULT_INPUT_CONFIG,
  JENJANG_OPTIONS,
  MATA_PELAJARAN_BY_JENJANG,
  MODEL_PEMBELAJARAN_OPTIONS,
  OFFICIAL_CP_BANK,
  PENDEKATAN_OPTIONS,
  SOAL_TYPES_OPTIONS,
} from "../data/officialCurriculumData";
import type {
  AiProvider,
  AiStatusInfo,
  AtpItem,
  CpBankEntry,
  DocType,
  JenjangPendidikan,
  LearningDocument,
  LearningInputConfig,
  LkpdContent,
  ModulAjarContent,
  TeacherProfile,
  TujuanPembelajaranItem,
} from "../types/curriculum";
import { makeSafeId } from "../lib/firestoreService";

interface GeneratorWorkspaceProps {
  mode: "buat_modul" | "buat_lkpd" | "buat_paket";
  profile: TeacherProfile;
  customCpBank: CpBankEntry[];
  aiStatus: AiStatusInfo;
  activeProvider: AiProvider;
  onChangeProvider: (p: AiProvider) => void;
  onSaveCustomCp: (entry: CpBankEntry) => Promise<void>;
  onDocumentCreated: (doc: LearningDocument) => Promise<void>;
}

type CpInputSource = "bank" | "manual" | "upload" | "ai_assist";

export const GeneratorWorkspace: React.FC<GeneratorWorkspaceProps> = ({
  mode,
  profile,
  customCpBank,
  aiStatus,
  activeProvider,
  onChangeProvider,
  onSaveCustomCp,
  onDocumentCreated,
}) => {
  const [inputConfig, setInputConfig] = useState<LearningInputConfig>(() => {
    const jenjang = profile.jenjangPendidikan || "SMP";
    const meta = JENJANG_OPTIONS.find((j) => j.value === jenjang) || JENJANG_OPTIONS[2];
    const mapelList = MATA_PELAJARAN_BY_JENJANG[jenjang];
    return {
      ...DEFAULT_INPUT_CONFIG,
      jenjang,
      fase: meta.fases[0],
      kelas: meta.kelasList[0],
      mataPelajaran: mapelList[0] || DEFAULT_INPUT_CONFIG.mataPelajaran,
    };
  });

  const [cpSource, setCpSource] = useState<CpInputSource>("bank");
  const [selectedCpId, setSelectedCpId] = useState<string>("");
  const [cpText, setCpText] = useState<string>(OFFICIAL_CP_BANK[0].capaianPembelajaran);
  const [cpElemen, setCpElemen] = useState<string>(OFFICIAL_CP_BANK[0].elemen);
  const [cpSumber, setCpSumber] = useState<string>(OFFICIAL_CP_BANK[0].sumberDokumen);
  const [cpTahun, setCpTahun] = useState<string>(OFFICIAL_CP_BANK[0].tahun);
  const [cpStatus, setCpStatus] = useState<CpBankEntry["statusVerifikasi"]>("resmi_terverifikasi");

  const [tpList, setTpList] = useState<TujuanPembelajaranItem[]>([
    {
      kode: "TP-1",
      rumusan: "Menganalisis konsep dasar materi pembelajaran serta keterkaitannya dengan fenomena nyata sekitar.",
      kataKerjaOperasional: "Menganalisis",
      kompetensi: "Analisis konsep dan keterkaitan",
      lingkupMateri: "Konsep inti dan aplikasi kontekstual",
      pertemuanKe: 1,
    },
  ]);
  const [atpList, setAtpList] = useState<AtpItem[]>([]);
  const [cpAnalysisNote, setCpAnalysisNote] = useState<string>("");

  const [lkpdVariant, setLkpdVariant] = useState<string>("Kelompok Berbasis Masalah");
  const [selectedSoalTypes, setSelectedSoalTypes] = useState<string[]>([
    "Pilihan Ganda",
    "Isian Singkat",
    "Uraian",
    "Soal HOTS",
  ]);

  const [analyzingCp, setAnalyzingCp] = useState(false);
  const [uploadingCp, setUploadingCp] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generationStepLabel, setGenerationStepLabel] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [validationWarnings, setValidationWarnings] = useState<string[]>([]);

  const jenjangMeta = useMemo(
    () => JENJANG_OPTIONS.find((j) => j.value === inputConfig.jenjang) || JENJANG_OPTIONS[2],
    [inputConfig.jenjang]
  );

  const allCpOptions = useMemo(
    () => [...customCpBank, ...OFFICIAL_CP_BANK].filter((c) => c.jenjang === inputConfig.jenjang),
    [customCpBank, inputConfig.jenjang]
  );

  const handleJenjangChange = (newJenjang: JenjangPendidikan) => {
    const meta = JENJANG_OPTIONS.find((j) => j.value === newJenjang) || JENJANG_OPTIONS[2];
    const mapels = MATA_PELAJARAN_BY_JENJANG[newJenjang];
    setInputConfig((prev) => ({
      ...prev,
      jenjang: newJenjang,
      fase: meta.fases[0],
      kelas: meta.kelasList[0],
      mataPelajaran: mapels[0] || prev.mataPelajaran,
    }));
  };

  const handleSelectBankCp = (entryId: string) => {
    setSelectedCpId(entryId);
    const found = [...customCpBank, ...OFFICIAL_CP_BANK].find((c) => c.id === entryId);
    if (!found) return;
    setCpText(found.capaianPembelajaran);
    setCpElemen(found.elemen);
    setCpSumber(found.sumberDokumen);
    setCpTahun(found.tahun);
    setCpStatus(found.statusVerifikasi);
    if (found.tujuanPembelajaran?.length) {
      setTpList(
        found.tujuanPembelajaran.map((rumusan, idx) => ({
          kode: `TP-${idx + 1}`,
          rumusan,
          kataKerjaOperasional: rumusan.split(" ")[0] || "Menganalisis",
          kompetensi: "Sesuai CP",
          lingkupMateri: inputConfig.topik,
          pertemuanKe: Math.min(inputConfig.jumlahPertemuan, idx + 1),
        }))
      );
    }
  };

  const handleUploadCpFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCp(true);
    setErrorMsg(null);
    try {
      const isBinary = file.type === "application/pdf" || file.type.startsWith("image/");
      let textContent = "";
      let base64Data = "";

      if (isBinary) {
        base64Data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const res = String(reader.result || "");
            resolve(res.split(",")[1] || "");
          };
          reader.onerror = () => reject(new Error("Gagal membaca file"));
          reader.readAsDataURL(file);
        });
      } else {
        textContent = await file.text();
      }

      const resp = await fetch("/api/ai/extract-cp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type || "text/plain",
          textContent,
          base64Data,
          jenjang: inputConfig.jenjang,
          mataPelajaran: inputConfig.mataPelajaran,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || "Gagal mengekstrak dokumen CP.");

      const extracted = json.data;
      setCpText(extracted.capaianPembelajaran || "");
      setCpElemen(extracted.elemen || "Elemen Utama");
      setCpSumber(extracted.sumberDokumen || `Dokumen Unggahan: ${file.name}`);
      setCpTahun(extracted.tahun || String(new Date().getFullYear()));
      setCpStatus("dokumen_unggahan_guru");

      if (Array.isArray(extracted.tujuanPembelajaran) && extracted.tujuanPembelajaran.length > 0) {
        setTpList(
          extracted.tujuanPembelajaran.map((t: string, i: number) => ({
            kode: `TP-${i + 1}`,
            rumusan: t,
            kataKerjaOperasional: t.split(" ")[0] || "Menjelaskan",
            kompetensi: "Sesuai Dokumen CP",
            lingkupMateri: inputConfig.topik,
            pertemuanKe: Math.min(inputConfig.jumlahPertemuan, i + 1),
          }))
        );
      }

      await onSaveCustomCp({
        id: makeSafeId("cp"),
        jenjang: inputConfig.jenjang,
        fase: extracted.fase || inputConfig.fase,
        mataPelajaran: extracted.mataPelajaran || inputConfig.mataPelajaran,
        elemen: extracted.elemen || "Unggahan Dokumen",
        capaianPembelajaran: extracted.capaianPembelajaran || "",
        sumberDokumen: extracted.sumberDokumen || file.name,
        tahun: extracted.tahun || "2024",
        statusVerifikasi: "dokumen_unggahan_guru",
        tujuanPembelajaran: extracted.tujuanPembelajaran || [],
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memproses dokumen CP.");
    } finally {
      setUploadingCp(false);
    }
  };

  const handleAnalyzeCpWithAi = async () => {
    setErrorMsg(null);
    if (!inputConfig.mataPelajaran.trim() || !inputConfig.topik.trim()) {
      setErrorMsg("Isi Mata Pelajaran dan Materi/Topik terlebih dahulu sebelum menganalisis CP.");
      return;
    }
    setAnalyzingCp(true);
    try {
      const resp = await fetch("/api/ai/analyze-cp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jenjang: inputConfig.jenjang,
          fase: inputConfig.fase,
          kelas: inputConfig.kelas,
          mataPelajaran: inputConfig.mataPelajaran,
          topik: inputConfig.topik,
          cpText: cpSource === "ai_assist" ? "" : cpText,
          sumberDokumen: cpSumber,
          provider: activeProvider,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || "Analisis CP gagal.");

      const d = json.data;
      if (cpSource === "ai_assist" && d.cpTeks) {
        setCpText(d.cpTeks);
        setCpElemen(d.elemen || "Elemen Terkait");
        setCpStatus(d.statusVerifikasi === "resmi_terverifikasi" ? "draf_ai" : d.statusVerifikasi || "draf_ai");
        setCpSumber("Saran Draf AI (Cocokkan dengan Keputusan BSKAP terbaru)");
        setCpTahun("2024/2026");
      }
      if (Array.isArray(d.tujuanPembelajaran) && d.tujuanPembelajaran.length > 0) {
        setTpList(d.tujuanPembelajaran);
      }
      if (Array.isArray(d.alurTujuanPembelajaran)) {
        setAtpList(d.alurTujuanPembelajaran);
      }
      setCpAnalysisNote(
        `Kompetensi: ${d.analisisKompetensi || "-"} | Lingkup Materi: ${d.analisisLingkupMateri || "-"} | Kesesuaian Fase: ${d.kesesuaianJenjangFase || "-"} (${d.catatanVerifikasi || ""})`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menganalisis CP.");
    } finally {
      setAnalyzingCp(false);
    }
  };

  const validateBeforeGenerate = (): boolean => {
    const warnings: string[] = [];
    if (!inputConfig.mataPelajaran.trim()) warnings.push("Mata pelajaran belum diisi.");
    if (!inputConfig.topik.trim()) warnings.push("Materi atau topik pembelajaran belum diisi.");
    if (!cpText.trim()) warnings.push("Capaian Pembelajaran (CP) masih kosong.");
    if (tpList.length === 0 || !tpList[0].rumusan.trim()) warnings.push("Minimal 1 Tujuan Pembelajaran (TP) harus diisi.");
    setValidationWarnings(warnings);
    return warnings.length === 0;
  };

  const handleGenerateDocument = async () => {
    setErrorMsg(null);
    if (!validateBeforeGenerate()) return;

    setGenerating(true);
    try {
      const cpPayload = {
        capaianPembelajaran: cpText,
        sumberDokumen: cpSumber,
        statusVerifikasi: cpStatus,
        elemen: cpElemen,
        tahun: cpTahun,
      };
      const tpStrings = tpList.map((t) => `${t.kode}: ${t.rumusan}`);
      const atpStrings = atpList.map((a) => `${a.urutan}. [${a.kodeTp}] ${a.fokusPembelajaran}`);

      let modulData: ModulAjarContent | undefined;
      let lkpdData: LkpdContent | undefined;

      if (mode === "buat_modul" || mode === "buat_paket") {
        setGenerationStepLabel("Menyusun Modul Ajar Pembelajaran Mendalam...");
        const resp = await fetch("/api/ai/generate-modul", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            inputConfig,
            teacherProfile: profile,
            cpData: cpPayload,
            tpList: tpStrings,
            atpList: atpStrings,
            provider: activeProvider,
          }),
        });
        const json = await resp.json();
        if (!resp.ok) throw new Error(json.error || "Gagal membuat Modul Ajar.");
        modulData = json.data as ModulAjarContent;
      }

      if (mode === "buat_lkpd" || mode === "buat_paket") {
        setGenerationStepLabel("Menyusun LKPD Terintegrasi & Rubrik Penilaian...");
        const resp = await fetch("/api/ai/generate-lkpd", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            inputConfig,
            tpList: tpStrings,
            lkpdVariant,
            soalTypes: selectedSoalTypes,
            modulContext: modulData ? `${modulData.judulModul} - ${modulData.pemahamanBermakna}` : "",
            provider: activeProvider,
          }),
        });
        const json = await resp.json();
        if (!resp.ok) throw new Error(json.error || "Gagal membuat LKPD.");
        lkpdData = json.data as LkpdContent;
      }

      setGenerationStepLabel("Menyimpan dokumen ke Cloud Firestore...");
      const docType: DocType =
        mode === "buat_modul" ? "modul_ajar" : mode === "buat_lkpd" ? "lkpd" : "modul_lkpd";

      const title =
        docType === "modul_ajar"
          ? modulData?.judulModul || `Modul Ajar ${inputConfig.mataPelajaran}: ${inputConfig.topik}`
          : docType === "lkpd"
          ? lkpdData?.judulLkpd || `LKPD ${inputConfig.mataPelajaran}: ${inputConfig.topik}`
          : `Paket Modul & LKPD: ${inputConfig.topik}`;

      const newDoc: LearningDocument = {
        id: makeSafeId("doc"),
        ownerId: profile.uid,
        docType,
        title: title.slice(0, 290),
        jenjang: inputConfig.jenjang,
        fase: inputConfig.fase,
        kelas: inputConfig.kelas,
        semester: inputConfig.semester,
        tahunAjaran: inputConfig.tahunAjaran,
        mataPelajaran: inputConfig.mataPelajaran,
        topik: inputConfig.topik,
        status: "draft",
        isTemplate: false,
        isShared: false,
        inputConfig,
        content: {
          modul: modulData,
          lkpd: lkpdData,
          attachments: [],
          customSections: [],
        },
        printSettings: {
          paperSize: "A4",
          orientation: "portrait",
          marginMm: 18,
          showPageNumbers: true,
        },
        revisionCount: 1,
      };

      await onDocumentCreated(newDoc);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Terjadi kesalahan saat menyusun dokumen.");
    } finally {
      setGenerating(false);
      setGenerationStepLabel("");
    }
  };

  const toggleSoalType = (t: string) => {
    setSelectedSoalTypes((prev) =>
      prev.includes(t) ? prev.filter((item) => item !== t) : [...prev, t]
    );
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header Halaman Generator */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl p-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {mode === "buat_modul"
              ? "Generator Modul Ajar Pembelajaran Mendalam"
              : mode === "buat_lkpd"
              ? "Generator LKPD Otomatis"
              : "Generator Paket Lengkap: Modul Ajar + LKPD"}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Lengkapi identitas pembelajaran dan analisis CP/TP agar AI menghasilkan perangkat ajar yang selaras dan siap pakai.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 self-start">
          <button
            type="button"
            onClick={() => onChangeProvider("gemini")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeProvider === "gemini" ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"
            }`}
          >
            Gemini AI (Utama)
          </button>
          <button
            type="button"
            onClick={() => onChangeProvider("openai")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeProvider === "openai" ? "bg-white text-emerald-700 shadow-sm" : "text-slate-600"
            }`}
          >
            ChatGPT {!aiStatus.openaiAvailable && "(Perlu Secret)"}
          </button>
        </div>
      </div>

      {activeProvider === "openai" && !aiStatus.openaiAvailable && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-xs text-amber-900">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <div>
            <p className="font-semibold">API Key OpenAI belum dikonfigurasi pada server</p>
            <p className="mt-1">
              Tambahkan <code className="font-mono bg-amber-100 px-1 rounded">OPENAI_API_KEY</code> pada panel Secrets atau beralih ke{" "}
              <button
                type="button"
                onClick={() => onChangeProvider("gemini")}
                className="underline font-semibold cursor-pointer"
              >
                Gemini AI (Gratis)
              </button>{" "}
              sebagai AI utama.
            </p>
          </div>
        </div>
      )}

      {/* Bagian 1: Formulir Input Data Pembelajaran (15 Kolom Wajib) */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="border-b border-slate-100 pb-3">
          <h2 className="text-base font-bold text-slate-900">1. Data Pembelajaran &amp; Kondisi Kelas</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            AI akan menyesuaikan bahasa, contoh kontekstual, dan aktivitas dengan jenjang serta kondisi sekolah Anda.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">1. Jenjang Pendidikan</label>
            <select
              value={inputConfig.jenjang}
              onChange={(e) => handleJenjangChange(e.target.value as JenjangPendidikan)}
              className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
            >
              {JENJANG_OPTIONS.map((j) => (
                <option key={j.value} value={j.value}>
                  {j.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">2. Fase</label>
            <select
              value={inputConfig.fase}
              onChange={(e) => setInputConfig({ ...inputConfig, fase: e.target.value })}
              className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
            >
              {jenjangMeta.fases.map((f) => (
                <option key={f} value={f}>
                  Fase {f}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">3. Kelas</label>
            <select
              value={inputConfig.kelas}
              onChange={(e) => setInputConfig({ ...inputConfig, kelas: e.target.value })}
              className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
            >
              {jenjangMeta.kelasList.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">4. Semester</label>
            <select
              value={inputConfig.semester}
              onChange={(e) => setInputConfig({ ...inputConfig, semester: e.target.value })}
              className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
            >
              <option value="Ganjil">Semester 1 (Ganjil)</option>
              <option value="Genap">Semester 2 (Genap)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">5. Tahun Ajaran</label>
            <input
              type="text"
              value={inputConfig.tahunAjaran}
              onChange={(e) => setInputConfig({ ...inputConfig, tahunAjaran: e.target.value })}
              placeholder="2026/2027"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">6. Mata Pelajaran</label>
            <input
              list="mapel-suggestions"
              value={inputConfig.mataPelajaran}
              onChange={(e) => setInputConfig({ ...inputConfig, mataPelajaran: e.target.value })}
              placeholder="Pilih atau ketik nama mata pelajaran"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
            <datalist id="mapel-suggestions">
              {MATA_PELAJARAN_BY_JENJANG[inputConfig.jenjang].map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            7. Materi atau Topik Pembelajaran <span className="text-red-600">*</span>
          </label>
          <input
            type="text"
            value={inputConfig.topik}
            onChange={(e) => setInputConfig({ ...inputConfig, topik: e.target.value })}
            placeholder="Contoh: Ekosistem dan Interaksi Makhluk Hidup / Pecahan Senilai / Teks Eksposisi"
            className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">8. Alokasi Waktu</label>
            <input
              type="text"
              value={inputConfig.alokasiWaktu}
              onChange={(e) => setInputConfig({ ...inputConfig, alokasiWaktu: e.target.value })}
              placeholder="2 x 40 Menit"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">9. Jumlah Pertemuan</label>
            <input
              type="number"
              min={1}
              max={12}
              value={inputConfig.jumlahPertemuan}
              onChange={(e) =>
                setInputConfig({ ...inputConfig, jumlahPertemuan: Math.max(1, Number(e.target.value) || 1) })
              }
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg tabular-nums focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">14. Jumlah Peserta Didik</label>
            <input
              type="number"
              min={1}
              max={100}
              value={inputConfig.jumlahSiswa}
              onChange={(e) =>
                setInputConfig({ ...inputConfig, jumlahSiswa: Math.max(1, Number(e.target.value) || 30) })
              }
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg tabular-nums focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">10. Model Pembelajaran</label>
            <select
              value={inputConfig.modelPembelajaran}
              onChange={(e) => setInputConfig({ ...inputConfig, modelPembelajaran: e.target.value })}
              className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
            >
              {MODEL_PEMBELAJARAN_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">11. Pendekatan Pembelajaran</label>
            <select
              value={inputConfig.pendekatanPembelajaran}
              onChange={(e) => setInputConfig({ ...inputConfig, pendekatanPembelajaran: e.target.value })}
              className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
            >
              {PENDEKATAN_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">12. Karakteristik Peserta Didik</label>
            <textarea
              rows={2}
              value={inputConfig.karakteristikSiswa}
              onChange={(e) => setInputConfig({ ...inputConfig, karakteristikSiswa: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">13. Sarana dan Prasarana</label>
            <textarea
              rows={2}
              value={inputConfig.saranaPrasarana}
              onChange={(e) => setInputConfig({ ...inputConfig, saranaPrasarana: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">15. Kondisi Lingkungan Sekolah</label>
            <textarea
              rows={2}
              value={inputConfig.kondisiLingkungan}
              onChange={(e) => setInputConfig({ ...inputConfig, kondisiLingkungan: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Bagian 2: Sistem CP dan TP Cerdas */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">2. Analisis Capaian Pembelajaran (CP) &amp; Tujuan Pembelajaran (TP)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih dari bank resmi BSKAP, unggah dokumen CP sekolah, input manual, atau analisis dengan AI.
            </p>
          </div>
          <button
            type="button"
            disabled={analyzingCp}
            onClick={handleAnalyzeCpWithAi}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            {analyzingCp ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {analyzingCp ? "Menganalisis CP..." : "Analisis CP & Susun TP/ATP Otomatis"}
          </button>
        </div>

        {/* 4 Pilihan Sumber CP */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 p-1 bg-slate-100 rounded-lg">
          {[
            { id: "bank", label: "Pilih dari Bank Data CP" },
            { id: "manual", label: "Input CP Manual" },
            { id: "upload", label: "Upload Dokumen CP" },
            { id: "ai_assist", label: "Minta AI Temukan CP" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCpSource(tab.id as CpInputSource)}
              className={`py-2 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                cpSource === tab.id ? "bg-white text-blue-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {cpSource === "bank" && (
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Bank CP Resmi ({allCpOptions.length} entri tersedia untuk jenjang {inputConfig.jenjang})
            </label>
            <select
              value={selectedCpId}
              onChange={(e) => handleSelectBankCp(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
            >
              <option value="">-- Pilih CP dari Bank Data --</option>
              {allCpOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  [Fase {c.fase}] {c.mataPelajaran} — {c.elemen} ({c.tahun})
                </option>
              ))}
            </select>
          </div>
        )}

        {cpSource === "upload" && (
          <div className="border border-dashed border-blue-300 bg-blue-50/50 rounded-xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <FileUp className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-slate-900">Unggah Dokumen CP Resmi (.pdf, .txt, .md, atau foto)</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  AI akan membaca isi dokumen unggahan Anda tanpa mengarang teks, lalu menyimpannya ke Bank CP pribadi Anda.
                </p>
              </div>
            </div>
            <label className="px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg cursor-pointer shrink-0 whitespace-nowrap">
              {uploadingCp ? "Membaca Dokumen..." : "Pilih File CP"}
              <input
                type="file"
                accept=".pdf,.txt,.md,.csv,image/*"
                onChange={handleUploadCpFile}
                className="hidden"
              />
            </label>
          </div>
        )}

        {cpSource === "ai_assist" && (
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs text-slate-700 flex items-start gap-2.5">
            <Database className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
            <span>
              Klik tombol <strong>Analisis CP &amp; Susun TP/ATP Otomatis</strong> di kanan atas agar AI menyusun draf CP yang relevan dengan topik Anda (ditandai sebagai Draf AI hingga Anda verifikasi dengan dokumen BSKAP terbaru).
            </span>
          </div>
        )}

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <label className="text-xs font-medium text-slate-700">Teks Capaian Pembelajaran (CP)</label>
            <div className="flex items-center gap-2 text-xs">
              <span
                className={`font-medium ${
                  cpStatus === "resmi_terverifikasi"
                    ? "text-emerald-700"
                    : cpStatus === "dokumen_unggahan_guru"
                    ? "text-blue-700"
                    : "text-amber-700"
                }`}
              >
                {cpStatus === "resmi_terverifikasi"
                  ? "Status: Resmi Terverifikasi"
                  : cpStatus === "dokumen_unggahan_guru"
                  ? "Status: Dokumen Unggahan Guru"
                  : "Status: Draf AI (Perlu Verifikasi)"}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-500">Tahun {cpTahun}</span>
            </div>
          </div>
          <textarea
            rows={3}
            value={cpText}
            onChange={(e) => {
              setCpText(e.target.value);
              if (cpSource === "manual") {
                setCpStatus("dokumen_unggahan_guru");
                setCpSumber("Input Manual Guru");
              }
            }}
            className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
          />
          <p className="text-xs text-slate-500 mt-1">Sumber Dokumen: {cpSumber}</p>
        </div>

        {cpAnalysisNote && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3.5 text-xs text-emerald-900">
            <strong>Hasil Analisis CP:</strong> {cpAnalysisNote}
          </div>
        )}

        {/* Daftar Tujuan Pembelajaran (Dapat Diedit, Tambah, Hapus) */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-800">
              Tujuan Pembelajaran (TP) Terukur ({tpList.length} item)
            </label>
            <button
              type="button"
              onClick={() =>
                setTpList((prev) => [
                  ...prev,
                  {
                    kode: `TP-${prev.length + 1}`,
                    rumusan: "",
                    kataKerjaOperasional: "Menjelaskan",
                    kompetensi: "",
                    lingkupMateri: inputConfig.topik,
                    pertemuanKe: Math.min(inputConfig.jumlahPertemuan, prev.length + 1),
                  },
                ])
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah TP
            </button>
          </div>

          <div className="space-y-2.5">
            {tpList.map((tp, idx) => (
              <div key={idx} className="flex items-start gap-2.5">
                <input
                  type="text"
                  value={tp.kode}
                  onChange={(e) => {
                    const next = [...tpList];
                    next[idx] = { ...next[idx], kode: e.target.value };
                    setTpList(next);
                  }}
                  className="w-20 px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-lg bg-slate-50"
                />
                <input
                  type="text"
                  value={tp.rumusan}
                  onChange={(e) => {
                    const next = [...tpList];
                    next[idx] = { ...next[idx], rumusan: e.target.value };
                    setTpList(next);
                  }}
                  placeholder="Tuliskan rumusan Tujuan Pembelajaran dengan Kata Kerja Operasional..."
                  className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setTpList((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="Hapus TP"
                  className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {atpList.length > 0 && (
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
            <p className="text-xs font-semibold text-slate-800 mb-2">Alur Tujuan Pembelajaran (ATP) Tersusun:</p>
            <ol className="space-y-1 text-xs text-slate-700">
              {atpList.map((a) => (
                <li key={a.urutan}>
                  <span className="font-mono font-semibold">{a.urutan}. [{a.kodeTp}]</span> {a.fokusPembelajaran}
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      {/* Bagian 3: Konfigurasi LKPD jika mode buat_lkpd atau buat_paket */}
      {(mode === "buat_lkpd" || mode === "buat_paket") && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">3. Pengaturan LKPD &amp; Variasi Soal</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Model / Jenis LKPD</label>
              <select
                value={lkpdVariant}
                onChange={(e) => setLkpdVariant(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Individu">LKPD Individu</option>
                <option value="Kelompok">LKPD Kelompok</option>
                <option value="Berbasis Proyek (PjBL)">LKPD Berbasis Proyek</option>
                <option value="Berbasis Masalah (PBL)">LKPD Berbasis Masalah</option>
                <option value="Eksperimen / Praktikum">LKPD Eksperimen / Observasi</option>
                <option value="Penguatan HOTS">LKPD HOTS</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-2">Jenis Soal yang Disertakan</label>
            <div className="flex flex-wrap gap-2">
              {SOAL_TYPES_OPTIONS.map((t) => {
                const active = selectedSoalTypes.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => toggleSoalType(t)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? "bg-blue-50 border-blue-600 text-blue-800"
                        : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {active ? "✓ " : "+ "}
                    {t}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Peringatan Validasi & Error */}
      {validationWarnings.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-900 space-y-1">
          <p className="font-semibold flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4" />
            Lengkapi data berikut sebelum membuat dokumen:
          </p>
          <ul className="list-disc pl-5">
            {validationWarnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-800">
          {errorMsg}
        </div>
      )}

      {/* Tombol Aksi Utama */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            Menerapkan prinsip Pembelajaran Mendalam (Berkesadaran, Bermakna, Menggembirakan) &amp; tersimpan otomatis ke Cloud Firestore.
          </span>
        </div>

        <button
          type="button"
          disabled={generating}
          onClick={handleGenerateDocument}
          className="inline-flex items-center gap-2.5 px-6 py-3.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          {generating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              {generationStepLabel || "Sedang Menyusun Dokumen..."}
            </>
          ) : (
            <>
              <RefreshCw className="w-4 h-4" />
              {mode === "buat_modul"
                ? "Buat Modul Ajar Sekarang"
                : mode === "buat_lkpd"
                ? "Buat LKPD Sekarang"
                : "Buat Modul Ajar + LKPD"}
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
};
