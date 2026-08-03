import { QRCodeCanvas } from "qrcode.react";
import { OfferZoneLogo } from "@/components/OfferZoneLogo";
import { getShopQrUrl, ShopQrShop } from "@/lib/shopQr";
import { cn } from "@/lib/utils";

type ShopQrCardProps = {
  shop: Pick<ShopQrShop, "id" | "name" | "profile_photo" | "qr_token" | "qr_active">;
  className?: string;
  compact?: boolean;
};

export function ShopQrCard({ shop, className, compact = false }: ShopQrCardProps) {
  const qrUrl = shop.qr_token ? getShopQrUrl(shop.qr_token) : null;

  return (
    <div className={cn("rounded-2xl border border-emerald-900/10 bg-[#fffaf0] p-4 text-slate-950 shadow-soft", className)}>
      <div className="rounded-xl border border-emerald-900/10 bg-white p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <OfferZoneLogo
              size={28}
              textClassName="text-[12px] font-black uppercase tracking-[0.16em] text-emerald-800"
              iconClassName="shadow-none"
            />
            <h3 className={cn("mt-1 font-black leading-tight tracking-tight", compact ? "text-[22px]" : "text-[28px]")}>
              {shop.name}
            </h3>
          </div>
          <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-emerald-950 text-sm font-bold text-white">
            {shop.profile_photo ? (
              <img src={shop.profile_photo} alt={`${shop.name} logo`} className="h-full w-full object-cover" />
            ) : (
              shop.name.slice(0, 2).toUpperCase()
            )}
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-[#e7d6a6] bg-[#fbf5df] p-4">
          <p className="text-[18px] font-black leading-tight">Scan to claim this shop&apos;s OfferZone deals</p>
          <p className="mt-2 text-[13px] leading-relaxed text-slate-700">
            Choose your offer, scan here, and show your claim code at checkout.
          </p>
        </div>

        <div className="mt-5 grid place-items-center rounded-xl bg-white p-4 ring-1 ring-slate-200">
          {qrUrl && shop.qr_active ? (
            <QRCodeCanvas
              id={`shop-qr-${shop.id}`}
              value={qrUrl}
              size={compact ? 150 : 190}
              includeMargin
              level="H"
              imageSettings={{
                src: "/offerzone-qr-center.svg",
                height: compact ? 30 : 38,
                width: compact ? 30 : 38,
                excavate: true,
              }}
            />
          ) : (
            <div className="grid h-[190px] w-[190px] place-items-center rounded-lg border border-dashed border-slate-300 text-center text-[13px] font-semibold text-slate-500">
              QR unavailable
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
          <div className="inline-flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.12em] text-emerald-800">
            <OfferZoneLogo size={18} iconOnly iconClassName="shadow-none" />
            Powered by OfferZone
          </div>
          <span className="rounded-full bg-[#d6b36a]/20 px-3 py-1 text-[11px] font-bold text-slate-800">
            Official shop QR
          </span>
        </div>
      </div>
    </div>
  );
}

export function downloadShopQrCardPng(shop: Pick<ShopQrShop, "id" | "name">) {
  const qrCanvas = document.getElementById(`shop-qr-${shop.id}`) as HTMLCanvasElement | null;
  if (!qrCanvas) return false;

  const poster = document.createElement("canvas");
  poster.width = 1080;
  poster.height = 1500;
  const ctx = poster.getContext("2d");
  if (!ctx) return false;

  ctx.fillStyle = "#fffaf0";
  ctx.fillRect(0, 0, poster.width, poster.height);

  ctx.fillStyle = "#ffffff";
  roundRect(ctx, 90, 90, 900, 1320, 48);
  ctx.fill();
  ctx.strokeStyle = "#dbe8df";
  ctx.lineWidth = 3;
  ctx.stroke();

  drawOfferZoneMark(ctx, 150, 145, 58);
  ctx.fillStyle = "#047857";
  ctx.font = "700 34px Inter, Arial, sans-serif";
  ctx.fillText("OFFERZONE", 224, 187);

  ctx.fillStyle = "#0f172a";
  ctx.font = "900 72px Inter, Arial, sans-serif";
  wrapCanvasText(ctx, shop.name, 150, 285, 760, 78, 2);

  ctx.fillStyle = "#fbf5df";
  roundRect(ctx, 150, 430, 780, 210, 28);
  ctx.fill();
  ctx.strokeStyle = "#e7d6a6";
  ctx.stroke();

  ctx.fillStyle = "#0f172a";
  ctx.font = "900 42px Inter, Arial, sans-serif";
  wrapCanvasText(ctx, "Scan to claim this shop's OfferZone deals", 190, 505, 700, 48, 2);
  ctx.fillStyle = "#475569";
  ctx.font = "500 28px Inter, Arial, sans-serif";
  wrapCanvasText(ctx, "Choose your offer, scan here, and show your claim code at checkout.", 190, 590, 700, 36, 2);

  ctx.fillStyle = "#ffffff";
  roundRect(ctx, 220, 725, 640, 640, 36);
  ctx.fill();
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.drawImage(qrCanvas, 280, 785, 520, 520);

  ctx.fillStyle = "#047857";
  ctx.font = "900 28px Inter, Arial, sans-serif";
  ctx.fillText("POWERED BY OFFERZONE", 150, 1338);

  const link = document.createElement("a");
  link.href = poster.toDataURL("image/png");
  link.download = `offerzone-shop-qr-card-${shop.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
  link.click();
  return true;
}

export const downloadShopQrPng = downloadShopQrCardPng;

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function drawOfferZoneMark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const scale = size / 192;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.fillStyle = "#0F766E";
  roundRect(ctx, 0, 0, 192, 192, 44);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(96, 96, 56, 0, Math.PI * 2);
  ctx.fillStyle = "#FAFAF8";
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(96, 48);
  ctx.bezierCurveTo(73.9, 48, 56, 65.9, 56, 88);
  ctx.bezierCurveTo(56, 119.5, 96, 144, 96, 144);
  ctx.bezierCurveTo(96, 144, 136, 119.5, 136, 88);
  ctx.bezierCurveTo(136, 65.9, 118.1, 48, 96, 48);
  ctx.closePath();
  ctx.fillStyle = "#0F766E";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(96, 88, 16, 0, Math.PI * 2);
  ctx.fillStyle = "#D6B36A";
  ctx.fill();

  ctx.fillStyle = "#D6B36A";
  roundRect(ctx, 56, 132, 80, 20, 8);
  ctx.fill();

  ctx.strokeStyle = "#0F766E";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(72, 140);
  ctx.lineTo(120, 140);
  ctx.stroke();

  ctx.restore();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
) {
  const words = text.split(/\s+/).filter(Boolean);
  let line = "";
  let lineCount = 0;

  for (const word of words) {
    const testLine = line ? `${line} ${word}` : word;
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, y + lineCount * lineHeight);
      line = word;
      lineCount += 1;
      if (lineCount >= maxLines) return;
    } else {
      line = testLine;
    }
  }

  if (line && lineCount < maxLines) {
    ctx.fillText(line, x, y + lineCount * lineHeight);
  }
}

export function printShopQrCard(shop: Pick<ShopQrShop, "id" | "name" | "profile_photo" | "qr_token" | "qr_active">) {
  const qrUrl = shop.qr_token ? getShopQrUrl(shop.qr_token) : "";
  const canvas = document.getElementById(`shop-qr-${shop.id}`) as HTMLCanvasElement | null;
  const qrImage = canvas?.toDataURL("image/png") ?? "";
  const safeName = escapeHtml(shop.name);
  const shopLogo = shop.profile_photo
    ? `<img src="${shop.profile_photo}" alt="" style="width:58px;height:58px;border-radius:999px;object-fit:cover;" />`
    : `<div style="width:58px;height:58px;border-radius:999px;background:#052e2b;color:#fff;display:grid;place-items:center;font-weight:800;">${safeName.slice(0, 2).toUpperCase()}</div>`;

  const html = `<!doctype html>
<html>
<head>
  <title>OfferZone QR - ${safeName}</title>
  <style>
    body{margin:0;background:#f7f1df;font-family:Inter,Arial,sans-serif;color:#0f172a;display:grid;place-items:center;min-height:100vh}
    .card{width:420px;background:#fffaf0;border:1px solid #eadcb8;border-radius:24px;padding:22px;box-shadow:0 18px 60px rgba(15,23,42,.16)}
    .inner{background:#fff;border:1px solid #dbe8df;border-radius:18px;padding:24px}
    .top{display:flex;align-items:flex-start;justify-content:space-between;gap:18px}
    .brand-row{display:flex;align-items:center;gap:8px}
    .brand-row img{width:28px;height:28px;border-radius:7px}
    .brand{font-size:12px;font-weight:900;letter-spacing:.16em;text-transform:uppercase;color:#047857}
    h1{margin:8px 0 0;font-size:30px;line-height:1.05}
    .cta{margin-top:24px;background:#fbf5df;border:1px solid #e7d6a6;border-radius:18px;padding:18px}
    .cta strong{font-size:21px;line-height:1.1}
    .cta p{margin:8px 0 0;color:#475569;font-size:14px;line-height:1.45}
    .qr{margin-top:24px;display:grid;place-items:center;background:#fff;border:1px solid #e2e8f0;border-radius:18px;padding:22px}
    .qr img{width:240px;height:240px}
    .footer{margin-top:22px;border-top:1px solid #e2e8f0;padding-top:16px;font-size:12px;font-weight:900;letter-spacing:.12em;text-transform:uppercase;color:#047857}
    @media print{body{background:#fff}.card{box-shadow:none}}
  </style>
</head>
<body>
  <main class="card">
    <section class="inner">
      <div class="top">
        <div><div class="brand-row"><img src="/offerzone-logo.svg" alt="" /><div class="brand">OfferZone</div></div><h1>${safeName}</h1></div>
        ${shopLogo}
      </div>
      <div class="cta"><strong>Scan to claim this shop's OfferZone deals</strong><p>Choose your offer, scan here, and show your claim code at checkout.</p></div>
      <div class="qr">${qrImage ? `<img src="${qrImage}" alt="QR code" />` : `<p>${qrUrl}</p>`}</div>
      <div class="footer">Powered by OfferZone</div>
    </section>
  </main>
  <script>window.addEventListener("load",()=>window.print());</script>
</body>
</html>`;

  const printWindow = window.open("", "_blank", "noopener,noreferrer");
  if (!printWindow) return false;
  printWindow.document.write(html);
  printWindow.document.close();
  return true;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
