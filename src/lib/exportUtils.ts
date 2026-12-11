import {
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  Packer,
  PageNumber,
  PageOrientation,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { jsPDF } from "jspdf";
import type { LearningDocument, LkpdContent, ModulAjarContent } from "../types/curriculum";

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function makeDocxTable(headers: string[], rows: string[][]): Table {
  const headerRow = new TableRow({
    children: headers.map(
      (h) =>
        new TableCell({
          shading: { fill: "DBEAFE" },
          children: [
            new Paragraph({
              children: [new TextRun({ text: h, bold: true, size: 20, color: "1E3A8A" })],
            }),
          ],
        })
    ),
  });

  const dataRows = rows.map(
    (r) =>
      new TableRow({
        children: r.map(
          (cell) =>
            new TableCell({
              children: [
                new Paragraph({
                  children: [new TextRun({ text: cell || " ", size: 20 })],
                }),
              ],
            })
        ),
      })
  );

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
      left: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
      right: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
      insideVertical: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
    },
    rows: [headerRow, ...dataRows],
  });
}

function headingP(text: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 100 },
    children: [new TextRun({ text, bold: true, size: 24, color: "1D4ED8" })],
  });
}

function bodyP(text: string, boldPrefix?: string): Paragraph {
  const runs: TextRun[] = [];
  if (boldPrefix) {
    runs.push(new TextRun({ text: `${boldPrefix} `, bold: true, size: 22 }));
  }
  runs.push(new TextRun({ text: text || "-", size: 22 }));
  return new Paragraph({
    spacing: { after: 100 },
    children: runs,
  });
}

function buildModulDocxChildren(modul: ModulAjarContent): Array<Paragraph | Table> {
  const children: Array<Paragraph | Table> = [];
  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 140 },
      children: [new TextRun({ text: modul.judulModul, bold: true, size: 30, color: "0F172A" })],
    })
  );

  children.push(headingP("1. Identitas Modul"));
  const id = modul.identitasModul;
  children.push(
    makeDocxTable(
      ["Komponen", "Keterangan"],
      [
        ["Nama Penyusun", id.namaPenyusun],
        ["Satuan Pendidikan", id.institusi],
        ["Tahun Ajaran", id.tahunAjaran],
        ["Jenjang / Fase", `${id.jenjang} / Fase ${id.fase}`],
        ["Kelas / Semester", id.kelasSemester],
        ["Mata Pelajaran", id.mataPelajaran],
        ["Alokasi Waktu", `${id.alokasiWaktu} (${id.jumlahPertemuan})`],
      ]
    )
  );

  children.push(headingP("2. Identifikasi Kesiapan Peserta Didik & Karakteristik Materi"));
  children.push(bodyP(modul.identifikasiKesiapanPesertaDidik, "Kesiapan Peserta Didik:"));
  children.push(bodyP(modul.karakteristikMateri, "Karakteristik Materi:"));

  children.push(headingP("3. Dimensi Profil Lulusan"));
  modul.dimensiProfilLulusan?.forEach((d) => {
    children.push(bodyP(d.implementasi, `• ${d.dimensi}:`));
  });

  children.push(headingP("4. Capaian Pembelajaran & Tujuan Pembelajaran"));
  children.push(bodyP(modul.capaianPembelajaran, "Capaian Pembelajaran (CP):"));
  children.push(bodyP(modul.sumberVerifikasiCp, "Sumber & Status Verifikasi:"));
  modul.tujuanPembelajaran?.forEach((tp, idx) => {
    children.push(bodyP(tp, `TP ${idx + 1}:`));
  });
  if (modul.alurTujuanPembelajaran?.length) {
    children.push(bodyP("", "Alur Tujuan Pembelajaran (ATP):"));
    modul.alurTujuanPembelajaran.forEach((a) => children.push(bodyP(a, "•")));
  }

  children.push(headingP("5. Pemahaman Bermakna & Pertanyaan Pemantik"));
  children.push(bodyP(modul.pemahamanBermakna, "Pemahaman Bermakna:"));
  modul.pertanyaanPemantik?.forEach((q, idx) => children.push(bodyP(q, `Pertanyaan ${idx + 1}:`)));

  children.push(headingP("6. Materi Pembelajaran"));
  children.push(bodyP(modul.materiPembelajaran?.ringkasanKonsep, "Ringkasan Konsep:"));
  children.push(bodyP(modul.materiPembelajaran?.uraianMateriMendalam, "Uraian Materi:"));
  children.push(bodyP(modul.materiPembelajaran?.contohKontekstual, "Contoh Kontekstual:"));

  children.push(headingP("7. Pendekatan Pembelajaran Mendalam & Desain Belajar"));
  const km = modul.kerangkaPembelajaranMendalam;
  if (km) {
    children.push(bodyP(km.prinsipBerkesadaran, "Berkesadaran (Mindful):"));
    children.push(bodyP(km.prinsipBermakna, "Bermakna (Meaningful):"));
    children.push(bodyP(km.prinsipMenggembirakan, "Menggembirakan (Joyful):"));
    children.push(bodyP(km.praktikPedagogis, "Praktik Pedagogis:"));
    children.push(bodyP(km.kemitraanPembelajaran, "Kemitraan Pembelajaran:"));
    children.push(bodyP(km.lingkunganPembelajaran, "Lingkungan Pembelajaran:"));
    children.push(bodyP(km.pemanfaatanDigital, "Pemanfaatan Digital:"));
  }
  children.push(bodyP(modul.modelDanMetode, "Model & Metode:"));
  children.push(bodyP(modul.saranaPrasarana, "Sarana & Prasarana:"));

  children.push(headingP("8. Langkah-Langkah Pembelajaran"));
  modul.langkahPembelajaran?.forEach((p) => {
    children.push(bodyP(p.topikPertemuan, `Pertemuan ${p.pertemuanKe}:`));
    children.push(
      bodyP(
        `Salam: ${p.pendahuluan.salamPembukaan} | Apersepsi: ${p.pendahuluan.apersepsi} | Motivasi: ${p.pendahuluan.motivasi} | Tujuan: ${p.pendahuluan.penyampaianTujuan}`,
        `A. Pendahuluan (${p.pendahuluan.durasi}):`
      )
    );
    children.push(
      makeDocxTable(
        ["Tahap & Prinsip", "Aktivitas Peserta Didik", "Aktivitas Guru", "Media & Digital"],
        p.inti.map((i) => [
          `${i.tahapPengalaman} (${i.durasi})\n${i.prinsipTerkait}`,
          i.aktivitasPesertaDidik,
          i.aktivitasGuru,
          `${i.penggunaanMedia} / ${i.integrasiDigital}`,
        ])
      )
    );
    children.push(
      bodyP(
        `Kesimpulan: ${p.penutup.kesimpulan} | Refleksi: ${p.penutup.refleksi} | Umpan Balik: ${p.penutup.umpanBalik} | Tindak Lanjut: ${p.penutup.tindakLanjut}`,
        `C. Penutup (${p.penutup.durasi}):`
      )
    );
  });

  children.push(headingP("9. Asesmen & Rubrik Penilaian"));
  children.push(bodyP(modul.asesmen?.diagnostik, "Asesmen Diagnostik:"));
  children.push(bodyP(modul.asesmen?.formatif, "Asesmen Formatif:"));
  children.push(bodyP(modul.asesmen?.sumatif, "Asesmen Sumatif:"));
  if (modul.asesmen?.rubrikPenilaian?.length) {
    children.push(
      makeDocxTable(
        ["Aspek", "Skor 4 (Sangat Baik)", "Skor 3 (Baik)", "Skor 2 (Cukup)", "Skor 1 (Perlu Bimbingan)"],
        modul.asesmen.rubrikPenilaian.map((r) => [r.aspek, r.skor4, r.skor3, r.skor2, r.skor1])
      )
    );
  }

  children.push(headingP("10. Pengayaan, Remedial, Refleksi & Pustaka"));
  children.push(bodyP(modul.pengayaan, "Pengayaan:"));
  children.push(bodyP(modul.remedial, "Remedial:"));
  modul.refleksiGuru?.forEach((r) => children.push(bodyP(r, "Refleksi Guru:")));
  modul.refleksiPesertaDidik?.forEach((r) => children.push(bodyP(r, "Refleksi Peserta Didik:")));
  modul.glosarium?.forEach((g) => children.push(bodyP(g.definisi, `${g.istilah}:`)));
  modul.daftarPustaka?.forEach((d) => children.push(bodyP(d, "•")));

  return children;
}

function buildLkpdDocxChildren(lkpd: LkpdContent): Array<Paragraph | Table> {
  const children: Array<Paragraph | Table> = [];
  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 140 },
      children: [new TextRun({ text: lkpd.judulLkpd, bold: true, size: 30, color: "0F172A" })],
    })
  );

  children.push(
    makeDocxTable(
      ["Identitas LKPD", "Keterangan"],
      [
        ["Identitas Peserta Didik", "Nama / Kelompok: ....................................   Kelas: ............"],
        ["Mata Pelajaran", lkpd.mataPelajaran],
        ["Kelas & Fase", lkpd.kelasDanFase],
        ["Materi Pembelajaran", lkpd.materiPembelajaran],
      ]
    )
  );

  children.push(headingP("A. Tujuan Pembelajaran & Petunjuk Pengerjaan"));
  lkpd.tujuanPembelajaran?.forEach((t, i) => children.push(bodyP(t, `${i + 1}.`)));
  lkpd.petunjukPengerjaan?.forEach((p, i) => children.push(bodyP(p, `•`)));
  if (lkpd.alatDanBahan?.length) {
    children.push(bodyP(lkpd.alatDanBahan.join(", "), "Alat & Bahan:"));
  }

  children.push(headingP("B. Ringkasan Materi & Aktivitas Peserta Didik"));
  children.push(bodyP(lkpd.ringkasanMateri));
  children.push(bodyP(lkpd.aktivitasSiswa?.deskripsiTugasUtama, `Tugas (${lkpd.aktivitasSiswa?.jenisKerja}):`));
  lkpd.aktivitasSiswa?.langkahKegiatan?.forEach((step, idx) =>
    children.push(bodyP(step, `Langkah ${idx + 1}:`))
  );

  if (lkpd.tabelKerjaPengamatan?.kolom?.length) {
    children.push(headingP(`C. ${lkpd.tabelKerjaPengamatan.judulTabel || "Tabel Pengamatan"}`));
    const blankRows = Array.from({ length: Math.max(3, lkpd.tabelKerjaPengamatan.jumlahBarisKosong || 4) }).map(
      () => lkpd.tabelKerjaPengamatan.kolom.map(() => " ")
    );
    const allRows = lkpd.tabelKerjaPengamatan.barisContoh?.length
      ? [lkpd.tabelKerjaPengamatan.barisContoh, ...blankRows]
      : blankRows;
    children.push(makeDocxTable(lkpd.tabelKerjaPengamatan.kolom, allRows));
  }

  children.push(headingP("D. Pertanyaan Pemahaman & Soal Latihan"));
  lkpd.pertanyaanPemahaman?.forEach((q, idx) => {
    children.push(bodyP(q, `Pemahaman ${idx + 1}:`));
    children.push(bodyP("..........................................................................................................."));
  });

  lkpd.soalLatihan?.forEach((s) => {
    children.push(bodyP(`[${s.jenisSoal} - ${s.levelKognitif}] ${s.pertanyaan}`, `${s.nomor}.`));
    s.opsiJawaban?.forEach((opt) => children.push(bodyP(opt, "   ")));
    if (!s.opsiJawaban?.length) {
      children.push(bodyP("Jawaban: ........................................................................................"));
    }
  });

  children.push(headingP("E. Tugas Proyek / Studi Kasus, Kesimpulan & Refleksi"));
  children.push(bodyP(lkpd.tugasProyekAtauStudiKasus, "Tugas Studi Kasus / Proyek:"));
  children.push(bodyP(lkpd.kesimpulanPrompt, "Kesimpulan Siswa:"));
  children.push(bodyP("..........................................................................................................."));
  lkpd.refleksiSiswa?.forEach((r) => children.push(bodyP(r, "•")));

  if (lkpd.penilaian?.rubrikPenilaian?.length) {
    children.push(headingP("F. Rubrik Penilaian (Halaman Guru)"));
    children.push(bodyP(lkpd.penilaian.pedomanPenskoran, "Pedoman Penskoran:"));
    children.push(
      makeDocxTable(
        ["Kriteria", "Sangat Baik", "Baik", "Cukup", "Perlu Bimbingan"],
        lkpd.penilaian.rubrikPenilaian.map((r) => [
          r.kriteria,
          r.sangatBaik,
          r.baik,
          r.cukup,
          r.perluBimbingan,
        ])
      )
    );
  }

  return children;
}

export async function exportDocumentToDocx(
  docModel: LearningDocument,
  scope: "modul" | "lkpd" | "all"
): Promise<void> {
  const children: Array<Paragraph | Table> = [];
  if ((scope === "modul" || scope === "all") && docModel.content.modul) {
    children.push(...buildModulDocxChildren(docModel.content.modul));
  }
  if ((scope === "lkpd" || scope === "all") && docModel.content.lkpd) {
    children.push(...buildLkpdDocxChildren(docModel.content.lkpd));
  }

  docModel.content.customSections?.forEach((sec) => {
    children.push(headingP(sec.title));
    children.push(bodyP(sec.body));
  });

  const isLandscape = docModel.printSettings?.orientation === "landscape";
  const isF4 = docModel.printSettings?.paperSize === "F4";
  // Twips: 1 mm = 56.6929 twips. A4: 210x297mm; F4/Folio: 215x330mm
  const widthTwips = isF4 ? 12189 : 11906;
  const heightTwips = isF4 ? 18709 : 16838;
  const marginTwips = Math.round((docModel.printSettings?.marginMm ?? 18) * 56.69);

  const wordDoc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: isLandscape ? heightTwips : widthTwips,
              height: isLandscape ? widthTwips : heightTwips,
              orientation: isLandscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
            },
            margin: {
              top: marginTwips,
              bottom: marginTwips,
              left: marginTwips,
              right: marginTwips,
            },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text: `${docModel.title} — ${docModel.mataPelajaran} (${docModel.jenjang})`,
                    size: 16,
                    color: "64748B",
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                children: [
                  new TextRun({ text: "Disusun dengan GURU CERDAS AI  |  Halaman ", size: 16, color: "64748B" }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, color: "64748B" }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(wordDoc);
  const safeFile = docModel.title.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 60);
  downloadBlob(blob, `${safeFile}_${scope}.docx`);
}

export function exportDocumentToPdf(
  docModel: LearningDocument,
  scope: "modul" | "lkpd" | "all"
): void {
  const isLandscape = docModel.printSettings?.orientation === "landscape";
  const isF4 = docModel.printSettings?.paperSize === "F4";
  const format: [number, number] | string = isF4 ? [215, 330] : "a4";
  const pdf = new jsPDF({
    orientation: isLandscape ? "landscape" : "portrait",
    unit: "mm",
    format,
  });

  const margin = docModel.printSettings?.marginMm ?? 16;
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const maxWidth = pageWidth - margin * 2;
  let y = margin + 4;

  const ensureSpace = (needed = 8) => {
    if (y + needed > pageHeight - margin - 6) {
      pdf.addPage();
      y = margin + 4;
    }
  };

  const writeHeading = (text: string) => {
    ensureSpace(12);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(12);
    pdf.setTextColor(29, 78, 216);
    const lines = pdf.splitTextToSize(text, maxWidth);
    pdf.text(lines, margin, y);
    y += lines.length * 5.5 + 2;
  };

  const writePara = (text: string, boldLabel?: string) => {
    if (!text && !boldLabel) return;
    pdf.setFontSize(10);
    pdf.setTextColor(15, 23, 42);
    const full = boldLabel ? `${boldLabel} ${text || "-"}` : text;
    pdf.setFont("helvetica", boldLabel && !text ? "bold" : "normal");
    const lines = pdf.splitTextToSize(full, maxWidth);
    for (const line of lines) {
      ensureSpace(6);
      pdf.text(line, margin, y);
      y += 4.8;
    }
    y += 1.5;
  };

  if ((scope === "modul" || scope === "all") && docModel.content.modul) {
    const m = docModel.content.modul;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(15);
    pdf.setTextColor(15, 23, 42);
    const titleLines = pdf.splitTextToSize(m.judulModul, maxWidth);
    pdf.text(titleLines, margin, y);
    y += titleLines.length * 6.5 + 4;

    writeHeading("1. Identitas Modul");
    writePara(`${m.identitasModul.namaPenyusun} | ${m.identitasModul.institusi}`, "Penyusun:");
    writePara(`${m.identitasModul.jenjang} / Fase ${m.identitasModul.fase} / ${m.identitasModul.kelasSemester}`, "Kelas/Fase:");
    writePara(`${m.identitasModul.mataPelajaran} (${m.identitasModul.alokasiWaktu})`, "Mapel & Waktu:");

    writeHeading("2. Kesiapan Siswa, Karakteristik Materi & Profil Lulusan");
    writePara(m.identifikasiKesiapanPesertaDidik, "Kesiapan Peserta Didik:");
    writePara(m.karakteristikMateri, "Karakteristik Materi:");
    m.dimensiProfilLulusan?.forEach((d) => writePara(d.implementasi, `• ${d.dimensi}:`));

    writeHeading("3. Capaian Pembelajaran & Tujuan Pembelajaran");
    writePara(m.capaianPembelajaran, "CP:");
    writePara(m.sumberVerifikasiCp, "Sumber:");
    m.tujuanPembelajaran?.forEach((tp, idx) => writePara(tp, `TP ${idx + 1}:`));

    writeHeading("4. Pendekatan Pembelajaran Mendalam");
    writePara(m.pemahamanBermakna, "Pemahaman Bermakna:");
    writePara(m.kerangkaPembelajaranMendalam?.prinsipBerkesadaran, "Berkesadaran:");
    writePara(m.kerangkaPembelajaranMendalam?.prinsipBermakna, "Bermakna:");
    writePara(m.kerangkaPembelajaranMendalam?.prinsipMenggembirakan, "Menggembirakan:");
    writePara(m.materiPembelajaran?.uraianMateriMendalam, "Materi Inti:");

    writeHeading("5. Langkah-Langkah Pembelajaran");
    m.langkahPembelajaran?.forEach((p) => {
      writePara(p.topikPertemuan, `Pertemuan ${p.pertemuanKe}:`);
      writePara(
        `${p.pendahuluan.salamPembukaan} | ${p.pendahuluan.apersepsi}`,
        `Pendahuluan (${p.pendahuluan.durasi}):`
      );
      p.inti.forEach((stage) => {
        writePara(
          `Siswa: ${stage.aktivitasPesertaDidik} | Guru: ${stage.aktivitasGuru} | Media: ${stage.penggunaanMedia}`,
          `• ${stage.tahapPengalaman} (${stage.prinsipTerkait}):`
        );
      });
      writePara(`${p.penutup.kesimpulan} | ${p.penutup.tindakLanjut}`, `Penutup (${p.penutup.durasi}):`);
    });

    writeHeading("6. Asesmen, Pengayaan, Remedial & Pustaka");
    writePara(m.asesmen?.diagnostik, "Diagnostik:");
    writePara(m.asesmen?.formatif, "Formatif:");
    writePara(m.asesmen?.sumatif, "Sumatif:");
    m.asesmen?.rubrikPenilaian?.forEach((r) =>
      writePara(`4: ${r.skor4} | 3: ${r.skor3} | 2: ${r.skor2} | 1: ${r.skor1}`, `Rubrik ${r.aspek}:`)
    );
    writePara(m.pengayaan, "Pengayaan:");
    writePara(m.remedial, "Remedial:");
    m.daftarPustaka?.forEach((d) => writePara(d, "•"));
  }

  if ((scope === "lkpd" || scope === "all") && docModel.content.lkpd) {
    if (scope === "all" && docModel.content.modul) {
      pdf.addPage();
      y = margin + 4;
    }
    const l = docModel.content.lkpd;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(15);
    pdf.setTextColor(15, 23, 42);
    const lTitle = pdf.splitTextToSize(l.judulLkpd, maxWidth);
    pdf.text(lTitle, margin, y);
    y += lTitle.length * 6.5 + 4;

    writePara("Nama / Kelompok: .......................................... Kelas: ................");
    writePara(`${l.mataPelajaran} | ${l.kelasDanFase} | ${l.materiPembelajaran}`);
    writeHeading("Tujuan & Petunjuk");
    l.tujuanPembelajaran?.forEach((t, i) => writePara(t, `${i + 1}.`));
    l.petunjukPengerjaan?.forEach((p) => writePara(p, "•"));
    writeHeading("Ringkasan Materi & Kegiatan");
    writePara(l.ringkasanMateri);
    writePara(l.aktivitasSiswa?.deskripsiTugasUtama, "Aktivitas:");
    l.aktivitasSiswa?.langkahKegiatan?.forEach((s, i) => writePara(s, `Langkah ${i + 1}:`));
    writeHeading("Pertanyaan Pemahaman & Soal Latihan");
    l.pertanyaanPemahaman?.forEach((q, i) => {
      writePara(q, `Pemahaman ${i + 1}:`);
      writePara("____________________________________________________________________");
    });
    l.soalLatihan?.forEach((s) => {
      writePara(`[${s.jenisSoal}] ${s.pertanyaan}`, `${s.nomor}.`);
      s.opsiJawaban?.forEach((o) => writePara(o, "  "));
    });
    writeHeading("Kesimpulan, Refleksi & Penilaian");
    writePara(l.kesimpulanPrompt);
    l.refleksiSiswa?.forEach((r) => writePara(r, "•"));
    writePara(l.penilaian?.pedomanPenskoran, "Pedoman Penskoran:");
  }

  if (docModel.printSettings?.showPageNumbers !== false) {
    const pageCount = pdf.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      pdf.setPage(i);
      pdf.setFontSize(8);
      pdf.setTextColor(100, 116, 139);
      pdf.text(`Halaman ${i} dari ${pageCount} — GURU CERDAS AI`, pageWidth - margin - 52, pageHeight - 8);
    }
  }

  const safeFile = docModel.title.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 60);
  pdf.save(`${safeFile}_${scope}.pdf`);
}
