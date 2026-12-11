import React, { useState } from "react";
import { Loader2, MessageSquareText, Send, ShieldAlert } from "lucide-react";
import type { AiProvider, AiStatusInfo, LearningDocument } from "../types/curriculum";

interface AiAssistantViewProps {
  activeDocument: LearningDocument | null;
  activeProvider: AiProvider;
  aiStatus: AiStatusInfo;
  onChangeProvider: (p: AiProvider) => void;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  providerUsed?: string;
}

export const AiAssistantView: React.FC<AiAssistantViewProps> = ({
  activeDocument,
  activeProvider,
  aiStatus,
  onChangeProvider,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content:
        "Halo Bapak/Ibu Guru! Saya siap membantu menyusun CP/TP, memperbaiki bahasa Modul Ajar, merancang kegiatan Pembelajaran Mendalam (Berkesadaran, Bermakna, Menggembirakan), membuat soal HOTS, atau memeriksa keselarasan asesmen.",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const quickPrompts = [
    "Periksa kesesuaian antara CP, TP, kegiatan inti, LKPD, dan asesmen pada dokumen aktif saya.",
    "Buatkan 3 soal HOTS studi kasus lengkap dengan rubrik penilaian untuk topik ini.",
    "Berikan ide kegiatan ice breaking yang menggembirakan dan bermakna selama 10 menit.",
    "Perbaiki bahasa pemahaman bermakna dan pertanyaan pemantik agar lebih memantik nalar kritis siswa.",
  ];

  const sendMessage = async (textToSend?: string) => {
    const content = (textToSend ?? input).trim();
    if (!content || loading) return;

    const nextMessages: ChatMessage[] = [...messages, { role: "user", content }];
    setMessages(nextMessages);
    if (!textToSend) setInput("");
    setLoading(true);

    try {
      const contextPayload = activeDocument
        ? {
            title: activeDocument.title,
            docType: activeDocument.docType,
            jenjang: activeDocument.jenjang,
            fase: activeDocument.fase,
            kelas: activeDocument.kelas,
            mataPelajaran: activeDocument.mataPelajaran,
            topik: activeDocument.topik,
            modulRingkas: activeDocument.content.modul
              ? {
                  cp: activeDocument.content.modul.capaianPembelajaran,
                  tp: activeDocument.content.modul.tujuanPembelajaran,
                  pemahamanBermakna: activeDocument.content.modul.pemahamanBermakna,
                }
              : null,
            lkpdRingkas: activeDocument.content.lkpd
              ? {
                  judul: activeDocument.content.lkpd.judulLkpd,
                  jumlahSoal: activeDocument.content.lkpd.soalLatihan?.length || 0,
                }
              : null,
          }
        : null;

      const resp = await fetch("/api/ai/assistant-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({ role: m.role, content: m.content })),
          activeDocumentContext: contextPayload,
          provider: activeProvider,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || "Gagal menghubungi AI Assistant.");

      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: json.reply, providerUsed: json.usedProvider },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: err instanceof Error ? err.message : "Maaf, terjadi kesalahan saat memproses pesan.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">AI Assistant Guru (Kontekstual)</h1>
          <p className="text-xs text-slate-600 mt-1">
            {activeDocument
              ? `Terhubung dengan dokumen aktif: ${activeDocument.title}`
              : "Belum ada dokumen aktif. Buka salah satu dokumen agar AI memahami konteks kelas Anda."}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 self-start">
          <button
            type="button"
            onClick={() => onChangeProvider("gemini")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              activeProvider === "gemini" ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"
            }`}
          >
            Gemini AI
          </button>
          <button
            type="button"
            onClick={() => onChangeProvider("openai")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              activeProvider === "openai" ? "bg-white text-emerald-700 shadow-sm" : "text-slate-600"
            }`}
          >
            ChatGPT / OpenAI
          </button>
        </div>
      </div>

      {activeProvider === "openai" && !aiStatus.openaiAvailable && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-xs text-amber-900">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <div>
            <p className="font-semibold">OpenAI API Key belum terpasang di server</p>
            <p className="mt-0.5">
              Tambahkan secret <code className="font-mono bg-amber-100 px-1 rounded">OPENAI_API_KEY</code> pada panel Settings &gt; Secrets agar ChatGPT aktif, atau gunakan Gemini AI yang sudah langsung aktif secara gratis.
            </p>
          </div>
        </div>
      )}

      {/* Tombol Saran Cepat */}
      <div className="flex flex-wrap gap-2">
        {quickPrompts.map((qp, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => sendMessage(qp)}
            className="text-left text-xs px-3 py-2 bg-white border border-slate-200 hover:border-blue-400 rounded-lg text-slate-700 cursor-pointer transition-colors"
          >
            {qp}
          </button>
        ))}
      </div>

      {/* Kotak Percakapan */}
      <div className="bg-white border border-slate-200 rounded-xl flex flex-col h-[520px]">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                  m.role === "user"
                    ? "bg-blue-700 text-white"
                    : "bg-slate-100 text-slate-900"
                }`}
              >
                {m.role === "assistant" && (
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-blue-700 mb-1">
                    <MessageSquareText className="w-3.5 h-3.5" />
                    <span>
                      {m.providerUsed === "openai" ? "ChatGPT (OpenAI)" : "Gemini AI"}
                    </span>
                  </div>
                )}
                {m.content}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
              AI sedang menyusun jawaban...
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-4 border-t border-slate-200 flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Tanyakan apa saja seputar Modul Ajar, LKPD, CP/TP, atau soal HOTS..."
            className="flex-1 px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="px-4 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            Kirim
          </button>
        </form>
      </div>
    </div>
  );
};
