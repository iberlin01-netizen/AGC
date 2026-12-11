import "dotenv/config";
import express from "express";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { GoogleGenAI, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const GEMINI_MODEL = "gemini-4-hydrogen";
const OPENAI_MODEL = "gpt-4o-mini";

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function getOpenAIKey(): string | null {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;
  return apiKey;
}

function cleanJsonString(raw: string): string {
  let text = raw.trim();
  if (text.startsWith("```json")) {
    text = text.slice(7);
  } else if (text.startsWith("```")) {
    text = text.slice(3);
  }
  if (text.endsWith("```")) {
    text = text.slice(0, -3);
  }
  return text.trim();
}

async function callOpenAIJson(systemPrompt: string, userPrompt: string): Promise<string> {
  const apiKey = getOpenAIKey();
  if (!apiKey) {
    throw new Error("OPENAI_NOT_CONFIGURED");
  }
  const resp = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });
  if (!resp.ok) {
    const errBody = await resp.text();
    throw new Error(`OpenAI API error (${resp.status}): ${errBody}`);
  }
  const data = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content ?? "{}";
}

async function callOpenAIChat(
  systemPrompt: string,
  messages: Array<{ role: "user" | "assistant"; content: string }>
): Promise<string> {
  const apiKey = getOpenAIKey();
  if (!apiKey) {
    throw new Error("OPENAI_NOT_CONFIGURED");
  }
  const resp = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        ...messages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
      ],
    }),
  });
  if (!resp.ok) {
    const errBody = await resp.text();
    throw new Error(`OpenAI API error (${resp.status}): ${errBody}`);
  }
  const data = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content ?? "";
}

async function generateStructuredJson(
  provider: string,
  systemPrompt: string,
  userPrompt: string,
  responseSchema?: Record<string, unknown>
): Promise<{ data: unknown; usedProvider: "gemini" | "openai"; warning?: string }> {
  if (provider === "openai") {
    const openAiKey = getOpenAIKey();
    if (!openAiKey) {
      throw new Error("OPENAI_NOT_CONFIGURED");
    }
    const raw = await callOpenAIJson(
      `${systemPrompt}\nKembalikan HANYA JSON valid sesuai instruksi.`,
      userPrompt
    );
    return { data: JSON.parse(cleanJsonString(raw)), usedProvider: "openai" };
  }

  const ai = getGeminiClient();
  if (!ai) {
    throw new Error("GEMINI_NOT_CONFIGURED");
  }
  const config: Record<string, unknown> = {
    systemInstruction: systemPrompt,
    responseMimeType: "application/json",
  };
  if (responseSchema) {
    config.responseSchema = responseSchema;
  }

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: userPrompt,
    config,
  });
  const text = cleanJsonString(response.text ?? "{}");
  return { data: JSON.parse(text), usedProvider: "gemini" };
}

function formatAiError(err: unknown): { status: number; message: string; code: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg === "OPENAI_NOT_CONFIGURED") {
    return {
      status: 400,
      code: "OPENAI_NOT_CONFIGURED",
      message:
        "API Key OpenAI (OPENAI_API_KEY) belum dikonfigurasi pada server. Silakan tambahkan OPENAI_API_KEY di menu Settings > Secrets, atau gunakan Gemini AI sebagai AI utama gratis.",
    };
  }
  if (msg === "GEMINI_NOT_CONFIGURED") {
    return {
      status: 500,
      code: "GEMINI_NOT_CONFIGURED",
      message:
        "GEMINI_API_KEY belum terdeteksi pada server. Pastikan GEMINI_API_KEY telah diatur di Settings > Secrets.",
    };
  }
  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      code: "RATE_LIMIT",
      message: "Batas permintaan AI tercapai sementara. Silakan tunggu beberapa saat lalu coba kembali.",
    };
  }
  return {
    status: 500,
    code: "AI_ERROR",
    message: msg || "Terjadi kesalahan saat menghubungi layanan AI.",
  };
}

function extractYouTubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) {
      const id = u.pathname.replace("/", "").trim();
      return id.length >= 6 ? id : null;
    }
    if (u.hostname.includes("youtube.com")) {
      const v = u.searchParams.get("v");
      if (v && v.length >= 6) return v;
      const parts = u.pathname.split("/").filter(Boolean);
      if ((parts[0] === "embed" || parts[0] === "shorts") && parts[1]) {
        return parts[1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "6mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get("/api/ai/status", (_req, res) => {
    res.json({
      geminiAvailable: Boolean(getGeminiClient()),
      openaiAvailable: Boolean(getOpenAIKey()),
      geminiModel: GEMINI_MODEL,
      openaiModel: OPENAI_MODEL,
    });
  });

  // 1. Analisis CP & Penyusunan TP + ATP
  app.post("/api/ai/analyze-cp", async (req, res) => {
    try {
      const {
        jenjang = "SMP",
        fase = "D",
        kelas = "VII",
        mataPelajaran = "",
        topik = "",
        cpText = "",
        sumberDokumen = "",
        provider = "gemini",
      } = req.body ?? {};

      if (!String(mataPelajaran).trim() || !String(topik).trim()) {
        res.status(400).json({ error: "Mata pelajaran dan topik pembelajaran wajib diisi." });
        return;
      }

      const systemPrompt = `Anda adalah pakar kurikulum nasional Indonesia (Kemendikdasmen / BSKAP) dan perancang pembelajaran mendalam (Deep Learning).
Tugas Anda: menganalisis Capaian Pembelajaran (CP) dan menyusun Tujuan Pembelajaran (TP) serta Alur Tujuan Pembelajaran (ATP) secara akurat.
ATURAN KETAT:
1. JANGAN mengarang nomor keputusan atau mengklaim sebuah draf CP sebagai dokumen resmi pemerintah apabila tidak diberikan teks CP resmi oleh pengguna.
2. Jika pengguna tidak menyertakan CP resmi, tandai statusVerifikasi sebagai "draf_ai" dan jelaskan secara jujur bahwa ini adalah saran draf yang perlu dicocokkan dengan dokumen BSKAP terbaru.
3. Setiap TP harus menggunakan kata kerja operasional (KKO) Taksonomi Bloom/Anderson atau SOLO Taxonomy yang terukur, memuat KOMPETENSI dan LINGKUP MATERI yang jelas sesuai fase ${fase} jenjang ${jenjang}.
4. Gunakan Bahasa Indonesia baku yang ramah guru.`;

      const userPrompt = `Konteks Pembelajaran:
- Jenjang: ${jenjang}
- Fase: ${fase}
- Kelas: ${kelas}
- Mata Pelajaran: ${mataPelajaran}
- Topik/Materi: ${topik}
- Sumber Dokumen CP yang diketahui: ${sumberDokumen || "Belum dilampirkan dokumen resmi"}
- Teks CP Referensi:
${cpText ? cpText : "(Tidak ada teks CP yang diinputkan. Susun draf saran CP yang relevan dengan topik dan jelaskan batas verifikasinya.)"}

Hasilkan JSON dengan struktur persis:
{
  "cpTeks": "string",
  "elemen": "string",
  "statusVerifikasi": "resmi_terverifikasi" | "dokumen_unggahan_guru" | "draf_ai",
  "catatanVerifikasi": "string",
  "analisisKompetensi": "string",
  "analisisLingkupMateri": "string",
  "kesesuaianJenjangFase": "string",
  "tujuanPembelajaran": [
    {
      "kode": "TP-1",
      "rumusan": "string",
      "kataKerjaOperasional": "string",
      "kompetensi": "string",
      "lingkupMateri": "string",
      "pertemuanKe": 1
    }
  ],
  "alurTujuanPembelajaran": [
    {
      "urutan": 1,
      "kodeTp": "TP-1",
      "fokusPembelajaran": "string",
      "prasyarat": "string"
    }
  ]
}`;

      const schema = {
        type: Type.OBJECT,
        properties: {
          cpTeks: { type: Type.STRING },
          elemen: { type: Type.STRING },
          statusVerifikasi: { type: Type.STRING },
          catatanVerifikasi: { type: Type.STRING },
          analisisKompetensi: { type: Type.STRING },
          analisisLingkupMateri: { type: Type.STRING },
          kesesuaianJenjangFase: { type: Type.STRING },
          tujuanPembelajaran: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                kode: { type: Type.STRING },
                rumusan: { type: Type.STRING },
                kataKerjaOperasional: { type: Type.STRING },
                kompetensi: { type: Type.STRING },
                lingkupMateri: { type: Type.STRING },
                pertemuanKe: { type: Type.INTEGER },
              },
            },
          },
          alurTujuanPembelajaran: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                urutan: { type: Type.INTEGER },
                kodeTp: { type: Type.STRING },
                fokusPembelajaran: { type: Type.STRING },
                prasyarat: { type: Type.STRING },
              },
            },
          },
        },
      };

      const result = await generateStructuredJson(provider, systemPrompt, userPrompt, schema);
      res.json(result);
    } catch (err) {
      const formatted = formatAiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // 2. Ekstrak CP dari dokumen yang diunggah guru (Teks atau PDF/Gambar base64)
  app.post("/api/ai/extract-cp", async (req, res) => {
    try {
      const { fileName = "", mimeType = "text/plain", textContent = "", base64Data = "", jenjang = "SMP", mataPelajaran = "" } = req.body ?? {};
      const ai = getGeminiClient();
      if (!ai) {
        throw new Error("GEMINI_NOT_CONFIGURED");
      }

      const instruction = `Anda mengekstrak Capaian Pembelajaran (CP) resmi dari dokumen yang diunggah oleh guru Indonesia.
Jangan mengarang CP yang tidak ada dalam dokumen. Ekstrak elemen, fase, mata pelajaran, tahun/nomor dokumen jika tercantum di teks, lalu rumuskan saran Tujuan Pembelajaran (TP) yang sesuai.
Kembalikan JSON dengan field:
{
  "jenjang": "string",
  "fase": "string",
  "mataPelajaran": "string",
  "elemen": "string",
  "sumberDokumen": "string",
  "tahun": "string",
  "capaianPembelajaran": "string",
  "tujuanPembelajaran": ["string"]
}`;

      const parts: Array<Record<string, unknown>> = [];
      if (base64Data && (mimeType === "application/pdf" || mimeType.startsWith("image/"))) {
        parts.push({
          inlineData: {
            mimeType,
            data: base64Data,
          },
        });
      }
      parts.push({
        text: `${instruction}\nNama file: ${fileName}\nKonteks jenjang: ${jenjang}, mapel: ${mataPelajaran}\n\nIsi dokumen:\n${String(textContent || "").slice(0, 30000)}`,
      });

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: { parts: parts as never },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              jenjang: { type: Type.STRING },
              fase: { type: Type.STRING },
              mataPelajaran: { type: Type.STRING },
              elemen: { type: Type.STRING },
              sumberDokumen: { type: Type.STRING },
              tahun: { type: Type.STRING },
              capaianPembelajaran: { type: Type.STRING },
              tujuanPembelajaran: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
          },
        },
      });
      res.json({ data: JSON.parse(cleanJsonString(response.text ?? "{}")) });
    } catch (err) {
      const formatted = formatAiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // 3. Generator Modul Ajar Pembelajaran Mendalam Otomatis
  app.post("/api/ai/generate-modul", async (req, res) => {
    try {
      const { inputConfig, teacherProfile, cpData, tpList, atpList, provider = "gemini" } = req.body ?? {};
      if (!inputConfig?.mataPelajaran || !inputConfig?.topik) {
        res.status(400).json({ error: "Data pembelajaran (mata pelajaran dan topik) belum lengkap." });
        return;
      }

      const systemPrompt = `Anda adalah pengembang perangkat ajar profesional Kurikulum Nasional Indonesia berbasis Pendekatan Pembelajaran Mendalam (Deep Learning).
SETIAP bagian Modul Ajar HARUS terisi lengkap, kontekstual, praktis untuk langsung dipakai mengajar di kelas nyata di Indonesia, bebas dari teks klise berulang, dan menerapkan 3 prinsip Pembelajaran Mendalam secara konkret:
1. BERKESADARAN (Mindful Learning): peserta didik sadar akan tujuan, fokus, regulasi diri, dan keterkaitan emosi/pikiran.
2. BERMAKNA (Meaningful Learning): mengaitkan konsep dengan realitas lokal Indonesia, pengalaman hidup, dan pemecahan masalah nyata.
3. MENGGEMBIRAKAN (Joyful Learning): suasana kelas aktif, rasa ingin tahu tinggi, kolaborasi positif, tantangan kreatif tanpa tekanan berlebih.
Pengalaman belajar wajib memuat alur MEMAHAMI -> MENGAPLIKASI -> MEREFLEKSI secara eksplisit dalam kegiatan inti.
Perhatikan Dimensi Profil Lulusan (8 dimensi: Keimanan dan Ketakwaan terhadap Tuhan YME, Kewargaan, Penalaran Kritis, Kreativitas, Kolaborasi, Kemandirian, Kesehatan, Komunikasi), Praktik Pedagogis, Kemitraan Pembelajaran, Lingkungan Pembelajaran, dan Pemanfaatan Digital.
Jangan pernah mengarang tautan URL palsu pada Daftar Pustaka.`;

      const userPrompt = `Buatlah Modul Ajar lengkap (format JSON) berdasarkan data berikut:
Profil Penyusun:
- Nama Guru: ${teacherProfile?.namaGuru || "Guru Mata Pelajaran"}
- Sekolah: ${teacherProfile?.namaSekolah || "Satuan Pendidikan"}
- Kabupaten/Kota & Provinsi: ${teacherProfile?.kabupatenKota || "-"}, ${teacherProfile?.provinsi || "-"}

Input Pembelajaran:
- Jenjang: ${inputConfig.jenjang}
- Fase: ${inputConfig.fase}
- Kelas: ${inputConfig.kelas}
- Semester: ${inputConfig.semester}
- Tahun Ajaran: ${inputConfig.tahunAjaran}
- Mata Pelajaran: ${inputConfig.mataPelajaran}
- Materi / Topik: ${inputConfig.topik}
- Alokasi Waktu: ${inputConfig.alokasiWaktu}
- Jumlah Pertemuan: ${inputConfig.jumlahPertemuan}
- Model Pembelajaran: ${inputConfig.modelPembelajaran}
- Pendekatan Pembelajaran: ${inputConfig.pendekatanPembelajaran}
- Karakteristik Peserta Didik: ${inputConfig.karakteristikSiswa}
- Jumlah Peserta Didik: ${inputConfig.jumlahSiswa}
- Sarana & Prasarana: ${inputConfig.saranaPrasarana}
- Kondisi Lingkungan Sekolah: ${inputConfig.kondisiLingkungan}

Capaian Pembelajaran (CP):
- Teks CP: ${cpData?.capaianPembelajaran || "Sesuaikan dengan topik dan fase (tandai sebagai saran yang perlu dicocokkan dengan dokumen resmi BSKAP)"}
- Sumber & Verifikasi: ${cpData?.sumberDokumen || "Draf AI"} (${cpData?.statusVerifikasi || "draf_ai"})

Tujuan Pembelajaran (TP):
${JSON.stringify(tpList || [], null, 2)}

Alur Tujuan Pembelajaran (ATP):
${JSON.stringify(atpList || [], null, 2)}

Kembalikan JSON dengan properti berikut:
{
  "judulModul": "string",
  "identitasModul": {
    "namaPenyusun": "string",
    "institusi": "string",
    "tahunAjaran": "string",
    "jenjang": "string",
    "fase": "string",
    "kelasSemester": "string",
    "mataPelajaran": "string",
    "alokasiWaktu": "string",
    "jumlahPertemuan": "string"
  },
  "identifikasiKesiapanPesertaDidik": "string",
  "karakteristikMateri": "string",
  "dimensiProfilLulusan": [
    { "dimensi": "string", "implementasi": "string" }
  ],
  "capaianPembelajaran": "string",
  "sumberVerifikasiCp": "string",
  "tujuanPembelajaran": ["string"],
  "alurTujuanPembelajaran": ["string"],
  "pemahamanBermakna": "string",
  "pertanyaanPemantik": ["string"],
  "materiPembelajaran": {
    "ringkasanKonsep": "string",
    "uraianMateriMendalam": "string",
    "contohKontekstual": "string"
  },
  "kerangkaPembelajaranMendalam": {
    "prinsipBerkesadaran": "string",
    "prinsipBermakna": "string",
    "prinsipMenggembirakan": "string",
    "praktikPedagogis": "string",
    "kemitraanPembelajaran": "string",
    "lingkunganPembelajaran": "string",
    "pemanfaatanDigital": "string"
  },
  "modelDanMetode": "string",
  "saranaPrasarana": "string",
  "mediaDanSumberBelajar": ["string"],
  "langkahPembelajaran": [
    {
      "pertemuanKe": 1,
      "topikPertemuan": "string",
      "pendahuluan": {
        "durasi": "string",
        "salamPembukaan": "string",
        "apersepsi": "string",
        "motivasi": "string",
        "penyampaianTujuan": "string"
      },
      "inti": [
        {
          "tahapPengalaman": "Memahami" | "Mengaplikasi" | "Merefleksi",
          "prinsipTerkait": "string",
          "durasi": "string",
          "aktivitasPesertaDidik": "string",
          "aktivitasGuru": "string",
          "penggunaanMedia": "string",
          "integrasiDigital": "string"
        }
      ],
      "penutup": {
        "durasi": "string",
        "kesimpulan": "string",
        "refleksi": "string",
        "umpanBalik": "string",
        "tindakLanjut": "string"
      }
    }
  ],
  "asesmen": {
    "diagnostik": "string",
    "formatif": "string",
    "sumatif": "string",
    "rubrikPenilaian": [
      {
        "aspek": "string",
        "skor4": "string",
        "skor3": "string",
        "skor2": "string",
        "skor1": "string"
      }
    ]
  },
  "pengayaan": "string",
  "remedial": "string",
  "refleksiGuru": ["string"],
  "refleksiPesertaDidik": ["string"],
  "glosarium": [
    { "istilah": "string", "definisi": "string" }
  ],
  "daftarPustaka": ["string"]
}`;

      const result = await generateStructuredJson(provider, systemPrompt, userPrompt);
      res.json(result);
    } catch (err) {
      const formatted = formatAiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // 4. Generator LKPD Otomatis Terintegrasi
  app.post("/api/ai/generate-lkpd", async (req, res) => {
    try {
      const {
        inputConfig,
        tpList,
        lkpdVariant = "kelompok",
        soalTypes = ["Pilihan Ganda", "Isian Singkat", "Uraian", "Soal HOTS"],
        modulContext = "",
        provider = "gemini",
      } = req.body ?? {};

      if (!inputConfig?.mataPelajaran || !inputConfig?.topik) {
        res.status(400).json({ error: "Data mata pelajaran dan topik wajib diisi untuk membuat LKPD." });
        return;
      }

      const systemPrompt = `Anda adalah perancang Lembar Kerja Peserta Didik (LKPD) inovatif untuk kurikulum Indonesia berbasis Pembelajaran Mendalam (Memahami, Mengaplikasi, Merefleksi).
Buatlah LKPD yang siap cetak, rapi, instruksional, memiliki ruang jawaban/tabel kerja yang jelas bagi siswa, serta variasi soal sesuai jenis yang diminta guru.`;

      const userPrompt = `Susunlah LKPD lengkap dalam format JSON untuk:
- Jenjang/Fase/Kelas: ${inputConfig.jenjang} / Fase ${inputConfig.fase} / Kelas ${inputConfig.kelas}
- Mata Pelajaran: ${inputConfig.mataPelajaran}
- Materi / Topik: ${inputConfig.topik}
- Jenis/Model LKPD: ${lkpdVariant}
- Jenis Soal yang Diminta: ${Array.isArray(soalTypes) ? soalTypes.join(", ") : "Pilihan Ganda, Uraian, HOTS"}
- Tujuan Pembelajaran: ${JSON.stringify(tpList || [])}
- Konteks Modul Ajar (jika terintegrasi): ${modulContext ? modulContext.slice(0, 1500) : "Sesuaikan dengan topik"}

Kembalikan JSON dengan struktur:
{
  "judulLkpd": "string",
  "identitasSiswaLabel": "Nama / Kelompok / Kelas / Tanggal",
  "mataPelajaran": "string",
  "kelasDanFase": "string",
  "materiPembelajaran": "string",
  "tujuanPembelajaran": ["string"],
  "petunjukPengerjaan": ["string"],
  "alatDanBahan": ["string"],
  "ringkasanMateri": "string",
  "panduanVisualPendukung": "string",
  "aktivitasSiswa": {
    "jenisKerja": "Individu" | "Kelompok",
    "deskripsiTugasUtama": "string",
    "langkahKegiatan": ["string"]
  },
  "tabelKerjaPengamatan": {
    "judulTabel": "string",
    "kolom": ["string"],
    "barisContoh": ["string"],
    "jumlahBarisKosong": 4
  },
  "pertanyaanPemahaman": ["string"],
  "soalLatihan": [
    {
      "nomor": 1,
      "jenisSoal": "string",
      "pertanyaan": "string",
      "opsiJawaban": ["string"],
      "levelKognitif": "string",
      "kunciJawaban": "string"
    }
  ],
  "tugasProyekAtauStudiKasus": "string",
  "kesimpulanPrompt": "string",
  "refleksiSiswa": ["string"],
  "penilaian": {
    "pedomanPenskoran": "string",
    "rubrikPenilaian": [
      {
        "kriteria": "string",
        "sangatBaik": "string",
        "baik": "string",
        "cukup": "string",
        "perluBimbingan": "string"
      }
    ]
  }
}`;

      const result = await generateStructuredJson(provider, systemPrompt, userPrompt);
      res.json(result);
    } catch (err) {
      const formatted = formatAiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // 5. AI Pencari Materi Pembelajaran (Search Grounding)
  app.post("/api/ai/search-material", async (req, res) => {
    try {
      const { query: topicQuery = "", jenjang = "SMP", mataPelajaran = "", provider = "gemini" } = req.body ?? {};
      if (!String(topicQuery).trim()) {
        res.status(400).json({ error: "Kata kunci atau topik materi wajib diisi." });
        return;
      }

      const ai = getGeminiClient();
      const accessedDate = new Date().toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });

      if (provider === "openai" && getOpenAIKey()) {
        const raw = await callOpenAIJson(
          "Anda asisten materi guru Indonesia. Jangan mengarang URL palsu. Bedakan analisis AI dengan sumber resmi.",
          `Jelaskan materi "${topicQuery}" untuk jenjang ${jenjang} mata pelajaran ${mataPelajaran}. Kembalikan JSON dengan field: penjelasanSesuaiJenjang, rangkumanMateri, contohKehidupanSehariHari (array string), contohPenerapan (array string), bahanBacaanSiswa, kerangkaPresentasi (array {slide, judul, poin}), keterkaitanCpTp, materiTambahan (array string).`
        );
        res.json({
          data: JSON.parse(cleanJsonString(raw)),
          verifiedSources: [],
          accessedDate,
          usedProvider: "openai",
          groundingNote: "Mode OpenAI tidak menyertakan pencarian web langsung. Gunakan mode Gemini untuk penelusuran sumber resmi Kemendikdasmen/BSKAP secara langsung.",
        });
        return;
      }

      if (!ai) {
        throw new Error("GEMINI_NOT_CONFIGURED");
      }

      const prompt = `Carikan dan susun materi pembelajaran lengkap untuk guru Indonesia mengenai topik: "${topicQuery}" (Jenjang: ${jenjang}, Mata Pelajaran: ${mataPelajaran || "Umum"}).
Utamakan rujukan pendidikan Indonesia resmi (Kemendikdasmen, BSKAP, Kurikulum Merdeka, buku teks Kemdikbud, Rumah Pendidikan) serta literatur tepercaya.
JANGAN mengarang URL palsu di dalam teks jawaban.
Susun dalam format JSON berikut (hanya JSON valid):
{
  "judulMateri": "string",
  "penjelasanSesuaiJenjang": "string",
  "rangkumanMateri": "string",
  "contohKehidupanSehariHari": ["string"],
  "contohPenerapan": ["string"],
  "bahanBacaanSiswa": "string",
  "kerangkaPresentasi": [
    { "slide": 1, "judul": "string", "poin": ["string"] }
  ],
  "keterkaitanCpTp": "string",
  "materiTambahan": ["string"]
}`;

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const verifiedSources = chunks
        .filter((c) => c.web?.uri && c.web?.title)
        .map((c) => ({
          title: c.web?.title || "Sumber Pendidikan",
          uri: c.web?.uri || "",
          accessedDate,
        }));

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(cleanJsonString(response.text ?? "{}"));
      } catch {
        parsed = {
          judulMateri: topicQuery,
          penjelasanSesuaiJenjang: response.text ?? "",
          rangkumanMateri: response.text ?? "",
          contohKehidupanSehariHari: [],
          contohPenerapan: [],
          bahanBacaanSiswa: response.text ?? "",
          kerangkaPresentasi: [],
          keterkaitanCpTp: "",
          materiTambahan: [],
        };
      }

      res.json({
        data: parsed,
        verifiedSources,
        accessedDate,
        usedProvider: "gemini",
      });
    } catch (err) {
      const formatted = formatAiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // 6. Rekomendasi Video Pembelajaran Terverifikasi (Search Grounding)
  app.post("/api/ai/search-videos", async (req, res) => {
    try {
      const { topic = "", jenjang = "SMP", mataPelajaran = "" } = req.body ?? {};
      if (!String(topic).trim()) {
        res.status(400).json({ error: "Topik video pembelajaran wajib diisi." });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        throw new Error("GEMINI_NOT_CONFIGURED");
      }

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Cari video pembelajaran edukatif di YouTube atau kanal pendidikan resmi (Kemendikdasmen, TV Edukasi, Rumah Belajar, atau guru/kreator pendidikan Indonesia terpercaya) tentang "${topic}" untuk jenjang ${jenjang} mata pelajaran ${mataPelajaran || "Umum"}.
Berikan ringkasan materi apa saja yang perlu dicari dari video tersebut untuk mendukung Tujuan Pembelajaran. JANGAN mengarang tautan URL di dalam teks.`,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const seen = new Set<string>();
      const verifiedVideos: Array<{
        title: string;
        channelName: string;
        url: string;
        thumbnailUrl: string;
        description: string;
        verified: boolean;
      }> = [];

      for (const c of chunks) {
        const uri = c.web?.uri;
        const title = c.web?.title;
        if (!uri || !title || seen.has(uri)) continue;
        const ytId = extractYouTubeId(uri);
        const isEduPortal =
          uri.includes("youtube.com") ||
          uri.includes("youtu.be") ||
          uri.includes("kemdikbud") ||
          uri.includes("kemendikdasmen") ||
          uri.includes("belajar.id");
        if (!ytId && !isEduPortal) continue;
        seen.add(uri);
        verifiedVideos.push({
          title,
          channelName: ytId ? "YouTube Edukasi" : "Portal Pendidikan",
          url: uri,
          thumbnailUrl: ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : "",
          description: `Video referensi relevan untuk topik ${topic} (${jenjang}).`,
          verified: true,
        });
      }

      res.json({
        summary: response.text ?? "",
        videos: verifiedVideos,
        youtubeSearchFallbackUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(
          `${topic} ${mataPelajaran} ${jenjang} pembelajaran`
        )}`,
      });
    } catch (err) {
      const formatted = formatAiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // 7. Generator Diagram / Infografis / Peta Konsep SVG Edukatif Gratis + Pencarian Media
  app.post("/api/ai/generate-diagram", async (req, res) => {
    try {
      const { topic = "", mediaKind = "peta_konsep", jenjang = "SMP", mataPelajaran = "" } = req.body ?? {};
      if (!String(topic).trim()) {
        res.status(400).json({ error: "Topik media ajar wajib diisi." });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        throw new Error("GEMINI_NOT_CONFIGURED");
      }

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Buatkan diagram visual edukatif bertipe "${mediaKind}" dalam bentuk SVG vector yang bersih, rapi, berwarna biru (#1D4ED8), biru muda (#DBEAFE), putih (#FFFFFF), dan aksen hijau (#059669) untuk materi "${topic}" (Jenjang ${jenjang}, Mapel ${mataPelajaran || "Umum"}).
Aturan ketat SVG:
- viewBox="0 0 800 450", width="100%", height="auto"
- Latar belakang putih bersih dengan judul di bagian atas.
- Gunakan kotak ber-radius (rx="10"), panah penghubung jelas, dan teks Bahasa Indonesia singkat yang tidak tumpang tindih.
- JANGAN gunakan tag <script> atau event handler.
Kembalikan JSON: { "title": "string", "caption": "string", "svgCode": "<svg ...>...</svg>" }`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              caption: { type: Type.STRING },
              svgCode: { type: Type.STRING },
            },
          },
        },
      });

      const parsed = JSON.parse(cleanJsonString(response.text ?? "{}"));
      // Sanitize SVG defensively on server
      const rawSvg = String(parsed.svgCode || "");
      const safeSvg = rawSvg
        .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
        .replace(/\son\w+="[^"]*"/gi, "")
        .replace(/\son\w+='[^']*'/gi, "");

      res.json({
        title: parsed.title || `Diagram ${topic}`,
        caption: parsed.caption || `Visualisasi ${mediaKind} untuk materi ${topic}.`,
        svgCode: safeSvg,
      });
    } catch (err) {
      const formatted = formatAiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // 8. AI Assistant Chat Kontekstual (Gemini / OpenAI)
  app.post("/api/ai/assistant-chat", async (req, res) => {
    try {
      const { messages = [], activeDocumentContext = null, provider = "gemini" } = req.body ?? {};
      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: "Pesan percakapan tidak boleh kosong." });
        return;
      }

      const contextText = activeDocumentContext
        ? `\n\nKONTEKS DOKUMEN AKTIF GURU:\n${JSON.stringify(activeDocumentContext).slice(0, 8000)}`
        : "\n\nBelum ada dokumen aktif yang dibuka guru saat ini.";

      const systemPrompt = `Anda adalah Asisten Digital GURU CERDAS AI untuk guru-guru Indonesia.
Bantu guru menganalisis CP, menyusun TP, memperbaiki bahasa Modul Ajar, membuat soal HOTS, menyusun rubrik penilaian, merancang kegiatan Pembelajaran Mendalam (Berkesadaran, Bermakna, Menggembirakan), serta memeriksa keselarasan CP-TP-Kegiatan-LKPD-Asesmen.
Jangan pernah mengarang tautan URL atau nomor regulasi CP yang tidak diverifikasi.${contextText}`;

      if (provider === "openai") {
        const reply = await callOpenAIChat(
          systemPrompt,
          messages.map((m: { role: "user" | "assistant"; content: string }) => ({
            role: m.role,
            content: String(m.content || ""),
          }))
        );
        res.json({ reply, usedProvider: "openai" });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        throw new Error("GEMINI_NOT_CONFIGURED");
      }

      const historyParts = messages.map((m: { role: string; content: string }) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: String(m.content || "") }],
      }));

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: historyParts as never,
        config: {
          systemInstruction: systemPrompt,
        },
      });

      res.json({
        reply: response.text ?? "Maaf, saya belum dapat menghasilkan jawaban saat ini.",
        usedProvider: "gemini",
      });
    } catch (err) {
      const formatted = formatAiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // Vite dev middleware or static dist serving
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`GURU CERDAS AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
