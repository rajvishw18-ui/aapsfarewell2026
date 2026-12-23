(function (global) {
  "use strict";

  // Ensure UTF-8 byte encoding in qrcode-generator when available
  if (global.qrcode && global.qrcode.stringToBytesFuncs && global.qrcode.stringToBytesFuncs["UTF-8"]) {
    global.qrcode.stringToBytes = global.qrcode.stringToBytesFuncs["UTF-8"];
  }

  function norm(str) {
    return String(str || "").trim().replace(/\s+/g, " ");
  }

  // QR code contains ONLY: 1. Payment Status (Yes/No), 2. ID, 3. Name
  function buildQrPayload(participant) {
    const paymentStatus = participant.paid ? "Yes" : "No";
    return [
      `Payment Status: ${paymentStatus}`,
      `ID: ${norm(participant.passId)}`,
      `Name: ${norm(participant.name)}`
    ].join("\n");
  }

  function parseQrPayload(rawText) {
    const text = String(rawText || "").trim();
    if (!text) return null;

    const getField = (regex) => {
      const m = text.match(regex);
      return m ? m[1].trim() : "";
    };

    const payRaw = getField(/^Payment\s*Status:\s*(.+)$/im);
    const passId = getField(/^ID:\s*(.+)$/im);
    const name = getField(/^Name:\s*(.+)$/im);

    if (payRaw && (passId || name)) {
      const paid = /^yes$/i.test(payRaw);
      return {
        source: "qr-text",
        paid,
        payText: paid ? "Yes" : "No",
        passId,
        name
      };
    }

    return {
      source: "lookup",
      query: text
    };
  }

  function makeQrMatrix(text) {
    const qr = global.qrcode(0, "M");
    qr.addData(text);
    qr.make();
    return qr;
  }

  function renderQrSvg(text) {
    const qr = makeQrMatrix(text);
    return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  }

  function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    const words = String(text || "").split(/\s+/);
    let line = "";
    let linesDrawn = 0;
    for (let i = 0; i < words.length; i++) {
      const testLine = line ? `${line} ${words[i]}` : words[i];
      if (ctx.measureText(testLine).width > maxWidth && line) {
        ctx.fillText(line, x, y);
        y += lineHeight;
        linesDrawn++;
        line = words[i];
        if (maxLines && linesDrawn >= maxLines - 1) {
          const rest = [line, ...words.slice(i + 1)].join(" ");
          let trimmed = rest;
          while (ctx.measureText(trimmed + "…").width > maxWidth && trimmed.length > 3) {
            trimmed = trimmed.slice(0, -1);
          }
          ctx.fillText(trimmed === rest ? rest : trimmed + "…", x, y);
          return y + lineHeight;
        }
      } else {
        line = testLine;
      }
    }
    if (line) {
      ctx.fillText(line, x, y);
      y += lineHeight;
    }
    return y;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawSparkle(ctx, cx, cy, r, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.quadraticCurveTo(cx, cy, cx + r, cy);
    ctx.quadraticCurveTo(cx, cy, cx, cy + r);
    ctx.quadraticCurveTo(cx, cy, cx - r, cy);
    ctx.quadraticCurveTo(cx, cy, cx, cy - r);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawLogoAndSave(canvas, participant, renderRest) {
    const finish = (img) => {
      renderRest(img);
      const safeName = norm(participant.name).replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
      const link = document.createElement("a");
      link.download = `${norm(participant.passId)}-${safeName || "pass"}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    };

    if (global.SCHOOL_LOGO_DATA_URL) {
      const img = new Image();
      img.onload = () => finish(img);
      img.onerror = () => finish(null);
      img.src = global.SCHOOL_LOGO_DATA_URL;
      return;
    }
    finish(null);
  }

  function exportPassAsPng(participant, settings) {
    const W = 1280;
    const H = 640;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    const isIvory = settings.theme === "ivory";

    drawLogoAndSave(canvas, participant, (logoImg) => {
      ctx.clearRect(0, 0, W, H);

      // Clip ticket with top & bottom semicircular notches
      const stubX = 895;
      const notchR = 16;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(28, 12);
      ctx.lineTo(stubX - notchR, 12);
      ctx.arc(stubX, 12, notchR, Math.PI, 0, true);
      ctx.lineTo(W - 28, 12);
      ctx.quadraticCurveTo(W - 12, 12, W - 12, 28);
      ctx.lineTo(W - 12, H - 28);
      ctx.quadraticCurveTo(W - 12, H - 12, W - 28, H - 12);
      ctx.lineTo(stubX + notchR, H - 12);
      ctx.arc(stubX, H - 12, notchR, 0, Math.PI, true);
      ctx.lineTo(28, H - 12);
      ctx.quadraticCurveTo(12, H - 12, 12, H - 28);
      ctx.lineTo(12, 28);
      ctx.quadraticCurveTo(12, 12, 28, 12);
      ctx.closePath();
      ctx.clip();

      // Background gradient
      const bgGrad = ctx.createLinearGradient(0, 0, W, H * 0.85);
      if (isIvory) {
        bgGrad.addColorStop(0, "#fffdf9");
        bgGrad.addColorStop(0.75, "#f6f0ea");
        bgGrad.addColorStop(1, "#efe4ec");
      } else {
        bgGrad.addColorStop(0, "#272053");
        bgGrad.addColorStop(0.36, "#3d3171");
        bgGrad.addColorStop(0.66, "#6f5d95");
        bgGrad.addColorStop(0.86, "#c6a5bd");
        bgGrad.addColorStop(1, "#e7cdd7");
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Subtle bokeh & curved arcs
      ctx.save();
      ctx.strokeStyle = isIvory ? "rgba(107, 88, 145, 0.12)" : "rgba(255, 255, 255, 0.12)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(820, 80, 220, 0.5, 2.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(1050, 240, 260, 1.8, 4.1);
      ctx.stroke();

      ctx.fillStyle = isIvory ? "rgba(107, 88, 145, 0.06)" : "rgba(255, 232, 245, 0.1)";
      ctx.beginPath();
      ctx.arc(820, 180, 62, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(740, 290, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Sparkles
      const sparkColor = isIvory ? "rgba(107, 88, 145, 0.35)" : "rgba(255, 236, 179, 0.72)";
      drawSparkle(ctx, 430, 82, 11, sparkColor);
      drawSparkle(ctx, 685, 92, 9, "rgba(255,255,255,0.65)");
      drawSparkle(ctx, 845, 86, 14, sparkColor);
      drawSparkle(ctx, 975, 165, 11, "rgba(255,255,255,0.7)");
      drawSparkle(ctx, 845, 430, 10, "rgba(255,255,255,0.65)");

      // Right stub soft panel
      ctx.fillStyle = isIvory ? "rgba(107, 88, 145, 0.06)" : "rgba(255, 255, 255, 0.16)";
      ctx.fillRect(stubX, 0, W - stubX, H);

      // Dashed vertical perforation
      ctx.save();
      ctx.setLineDash([9, 8]);
      ctx.strokeStyle = isIvory ? "rgba(107, 88, 145, 0.55)" : "rgba(255, 255, 255, 0.85)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(stubX, 28);
      ctx.lineTo(stubX, H - 28);
      ctx.stroke();
      ctx.restore();

      ctx.restore(); // End clip

      // Ticket outer border with notches
      ctx.strokeStyle = isIvory ? "#6b5891" : "rgba(255, 255, 255, 0.82)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(28, 12);
      ctx.lineTo(stubX - notchR, 12);
      ctx.arc(stubX, 12, notchR, Math.PI, 0, true);
      ctx.lineTo(W - 28, 12);
      ctx.quadraticCurveTo(W - 12, 12, W - 12, 28);
      ctx.lineTo(W - 12, H - 28);
      ctx.quadraticCurveTo(W - 12, H - 12, W - 28, H - 12);
      ctx.lineTo(stubX + notchR, H - 12);
      ctx.arc(stubX, H - 12, notchR, 0, Math.PI, true);
      ctx.lineTo(28, H - 12);
      ctx.quadraticCurveTo(12, H - 12, 12, H - 28);
      ctx.lineTo(12, 28);
      ctx.quadraticCurveTo(12, 12, 28, 12);
      ctx.stroke();

      const mainText = isIvory ? "#241c44" : "#ffffff";
      const mutedText = isIvory ? "#5b4d7d" : "rgba(255, 255, 255, 0.82)";

      // School Logo + School Name
      let textX = 54;
      if (logoImg) {
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.35)";
        ctx.shadowBlur = 8;
        ctx.drawImage(logoImg, 52, 42, 86, 86);
        ctx.restore();
        textX = 154;
      }

      ctx.fillStyle = mainText;
      ctx.font = "700 24px Georgia, serif";
      const schoolUpper = norm(settings.schoolName).toUpperCase();
      const words = schoolUpper.split(" ");
      if (words.length >= 3) {
        const mid = Math.ceil(words.length / 2);
        ctx.fillText(words.slice(0, mid).join(" "), textX, 78);
        ctx.fillText(words.slice(mid).join(" "), textX, 108);
      } else {
        ctx.fillText(schoolUpper, textX, 94);
      }

      // Event Title & Subtitle
      ctx.fillStyle = mainText;
      ctx.font = "700 50px Georgia, serif";
      ctx.fillText(norm(settings.eventTitle), 54, 184);

      ctx.fillStyle = mutedText;
      ctx.font = "500 22px 'Segoe UI', sans-serif";
      ctx.fillText(norm(settings.subtitle), 54, 218);

      // Ornamental divider
      ctx.strokeStyle = isIvory ? "rgba(91, 77, 125, 0.45)" : "rgba(255, 255, 255, 0.5)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(54, 242);
      ctx.lineTo(175, 242);
      ctx.moveTo(275, 242);
      ctx.lineTo(400, 242);
      ctx.stroke();
      drawSparkle(ctx, 225, 242, 8, sparkColor);
      ctx.fillStyle = mutedText;
      ctx.font = "600 18px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText("∞", 198, 247);
      ctx.fillText("∞", 252, 247);
      ctx.textAlign = "left";

      // Participant Name
      ctx.fillStyle = mutedText;
      ctx.font = "600 16px 'Segoe UI', sans-serif";
      ctx.fillText("PARTICIPANT NAME", 54, 286);

      ctx.fillStyle = mainText;
      ctx.font = "700 40px Georgia, serif";
      ctx.fillText(norm(participant.name), 54, 330);

      // Class & Stream Frosted Pills
      function drawPill(px, py, label, val) {
        ctx.font = "600 19px 'Segoe UI', sans-serif";
        const w1 = ctx.measureText(label + " ").width;
        ctx.font = "700 19px 'Segoe UI', sans-serif";
        const w2 = ctx.measureText(val).width;
        const pw = w1 + w2 + 34;
        ctx.fillStyle = isIvory ? "rgba(107, 88, 145, 0.1)" : "rgba(255, 255, 255, 0.18)";
        ctx.strokeStyle = isIvory ? "rgba(107, 88, 145, 0.35)" : "rgba(255, 255, 255, 0.36)";
        ctx.lineWidth = 1.5;
        roundRect(ctx, px, py, pw, 38, 19);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = mutedText;
        ctx.font = "600 19px 'Segoe UI', sans-serif";
        ctx.fillText(label + " ", px + 17, py + 25);
        ctx.fillStyle = mainText;
        ctx.font = "700 19px 'Segoe UI', sans-serif";
        ctx.fillText(val, px + 17 + w1, py + 25);
        return pw;
      }

      const p1w = drawPill(54, 352, "CLASS:", norm(participant.className));
      drawPill(54 + p1w + 14, 352, "STREAM:", norm(participant.stream));

      // Invitation Quote Frosted Box
      const qY = 414;
      const qW = stubX - 96;
      ctx.fillStyle = isIvory ? "rgba(107, 88, 145, 0.08)" : "rgba(255, 255, 255, 0.15)";
      ctx.strokeStyle = isIvory ? "rgba(107, 88, 145, 0.25)" : "rgba(255, 255, 255, 0.3)";
      ctx.lineWidth = 1.5;
      roundRect(ctx, 54, qY, qW, 114, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = mainText;
      ctx.font = "italic 20px Georgia, serif";
      wrapCanvasText(ctx, `“${norm(settings.quote)}”`, 74, qY + 38, qW - 40, 29, 3);

      // Footer: Hosting Committee Number ONLY (No payment status on printable pass)
      ctx.fillStyle = mainText;
      ctx.font = "600 20px 'Segoe UI', sans-serif";
      ctx.fillText(`Hosting Committee:  ${norm(settings.committeePhone)}`, 54, 578);

      // Stub Right Side: White Pill Pass ID + QR + Caption
      const centerX = stubX + (W - stubX - 12) / 2;

      ctx.save();
      ctx.shadowColor = "rgba(34, 24, 68, 0.2)";
      ctx.shadowBlur = 12;
      ctx.fillStyle = isIvory ? "#32275b" : "rgba(255, 255, 255, 0.94)";
      roundRect(ctx, centerX - 90, 56, 180, 44, 22);
      ctx.fill();
      ctx.restore();

      ctx.textAlign = "center";
      ctx.fillStyle = isIvory ? "#ffffff" : "#32275b";
      ctx.font = "800 22px Consolas, monospace";
      ctx.fillText(norm(participant.passId), centerX, 86);

      // QR Code
      const payload = buildQrPayload(participant);
      const qr = makeQrMatrix(payload);
      const count = qr.getModuleCount();
      const qrBoxSize = 276;
      const pad = 16;
      const qrOriginX = centerX - qrBoxSize / 2;
      const qrOriginY = 152;

      ctx.save();
      ctx.shadowColor = "rgba(32, 22, 64, 0.24)";
      ctx.shadowBlur = 18;
      ctx.fillStyle = "#ffffff";
      roundRect(ctx, qrOriginX, qrOriginY, qrBoxSize, qrBoxSize, 18);
      ctx.fill();
      ctx.restore();

      const cell = (qrBoxSize - pad * 2) / count;
      ctx.fillStyle = "#000000";
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (qr.isDark(r, c)) {
            ctx.fillRect(
              qrOriginX + pad + c * cell,
              qrOriginY + pad + r * cell,
              Math.ceil(cell),
              Math.ceil(cell)
            );
          }
        }
      }

      ctx.fillStyle = "#2b224a";
      ctx.font = "700 18px 'Segoe UI', sans-serif";
      ctx.fillText("Scan QR for Payment Status", centerX, 466);

      ctx.strokeStyle = "rgba(43, 34, 74, 0.22)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(stubX + 34, 534);
      ctx.lineTo(W - 46, 534);
      ctx.stroke();

      ctx.fillStyle = "#46386c";
      ctx.font = "700 14px 'Segoe UI', sans-serif";
      const bottomTag = `ENTRY PASS • ${norm(settings.eventTitle).toUpperCase()}`;
      ctx.fillText(bottomTag, centerX, 568);
    });
  }

  global.FarewellCryptoQR = {
    buildQrPayload,
    parseQrPayload,
    renderQrSvg,
    exportPassAsPng
  };
})(window);
