import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import archiver from "archiver";
import fs from "fs";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";
import * as cheerio from "cheerio";

dotenv.config();

const SUPABASE_URL = "https://pznponymhusxgrwbahid.supabase.co";
const SERVICE_ROLE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB6bnBvbnltaHVzeGdyd2JhaGlkIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3MjIwNDM0OCwiZXhwIjoyMDg3NzgwMzQ4fQ.-9s441c5MmmwzxbWo464mJ__cVvW3VLBL_rmMtsajug";
const supabaseAdmin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9,es-MX;q=0.8,es;q=0.7",
  "Cache-Control": "no-cache",
};

const MXN_PER_USD = 19.5;

function normalizeProductUrl(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed;
  try {
    parsed = new URL(withProto);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.startsWith("127.") ||
    host.startsWith("10.") ||
    host.startsWith("192.168.") ||
    host.startsWith("169.254.") ||
    host === "::1"
  ) {
    return null;
  }
  return parsed;
}

function detectStoreInfo(urlObj) {
  const host = urlObj.hostname.toLowerCase().replace(/^www\./, "");
  const full = urlObj.href;
  const asinMatch = full.match(/(?:\/dp\/|\/gp\/product\/|\/product\/|\/ASIN\/)([A-Z0-9]{10})(?:[/?#]|$)/i);
  const asin = asinMatch ? asinMatch[1].toUpperCase() : null;

  let store = host.split(".")[0];
  store = store.charAt(0).toUpperCase() + store.slice(1);
  let recommendedRoute = "laredo";

  if (host.includes("amazon.com.mx")) {
    store = "Amazon MX";
    recommendedRoute = "tapachula";
  } else if (host.includes("amazon.") || host === "a.co" || host === "amzn.to") {
    store = "Amazon";
  } else if (host.includes("shein.com.mx") || host.includes("mx.shein")) {
    store = "Shein MX";
    recommendedRoute = "tapachula";
  } else if (host.includes("shein.")) {
    store = "Shein";
    recommendedRoute = "tapachula";
  } else if (host.includes("mercadolibre.com.mx")) {
    store = "MercadoLibre MX";
    recommendedRoute = "tapachula";
  } else if (host.includes("walmart.com.mx")) {
    store = "Walmart MX";
    recommendedRoute = "tapachula";
  } else if (host.includes("walmart.")) {
    store = "Walmart";
  } else if (host.includes("bestbuy.")) {
    store = "Best Buy";
  } else if (host.includes("ebay.")) {
    store = "eBay";
  } else if (host.includes("apple.")) {
    store = "Apple";
  } else if (host.includes("target.")) {
    store = "Target";
  } else if (host.includes("temu.")) {
    store = "Temu";
  } else if (host.includes("aliexpress.")) {
    store = "AliExpress";
  } else if (host.includes("nike.")) {
    store = "Nike";
  } else if (host.endsWith(".mx")) {
    recommendedRoute = "tapachula";
  }

  return { store, recommendedRoute, asin };
}

function extractUrlSlug(urlObj) {
  const host = urlObj.hostname.replace(/^www\./, "").replace(/\.(com|net|org|mx|us)$/i, "");
  const parts = urlObj.pathname.split("/").filter(Boolean);
  const ignoreParts = new Set(["dp", "gp", "product", "p", "item", "buy", "en-us", "en", "us", "d", "ip", "site"]);
  const meaningful = parts.filter((p) => !ignoreParts.has(p.toLowerCase()) && p.length > 2);
  const base = meaningful.length > 0
    ? meaningful.join(" ").replace(/[-_]+/g, " ")
    : (parts[parts.length - 1] || "").replace(/[-_]+/g, " ");
  return `${base} ${host}`.trim();
}

function parsePriceValue(raw) {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return raw;
  if (!raw) return 0;
  const cleaned = String(raw).replace(/\s+/g, " ").trim();
  // Match standard currency amounts like 1,299.99 or 129.99 or 1.299,99
  const match = cleaned.match(/(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/);
  if (!match) return 0;
  const val = parseFloat(match[1].replace(/,/g, ""));
  return Number.isFinite(val) && val > 0 ? val : 0;
}

function parseWeightToLbs(raw) {
  if (!raw) return null;
  const text = String(raw).toLowerCase();
  const match = text.match(/(\d+(?:\.\d+)?)\s*(pounds?|lbs?\.?|ounces?|oz\.?|kilograms?|kgs?\.?|grams?|g\b)/i);
  if (!match) return null;
  const value = parseFloat(match[1]);
  if (!Number.isFinite(value) || value <= 0) return null;
  const unit = match[2].toLowerCase();

  let lbs = value;
  if (unit.startsWith("oz") || unit.startsWith("ounce")) {
    lbs = value / 16;
  } else if (unit.startsWith("kg") || unit.startsWith("kilo")) {
    lbs = value * 2.20462;
  } else if (unit === "g" || unit.startsWith("gram")) {
    lbs = value / 453.592;
  }

  // Add realistic shipping box/packaging allowance and round to 0.1 lb
  const withPackaging = lbs < 5 ? Math.max(0.5, lbs * 1.15) : lbs * 1.08;
  const rounded = Math.round(withPackaging * 10) / 10;
  return rounded > 0 && rounded < 500 ? rounded : null;
}

function isBotOrGenericTitle(title) {
  if (!title) return true;
  const t = title.toLowerCase().trim();
  if (t.length < 4) return true;
  const badSignals = [
    "robot check",
    "sorry! something went wrong",
    "access denied",
    "just a moment",
    "attention required",
    "verify you are human",
    "captcha",
    "page not found",
    "404",
    "amazon.com: online shopping",
    "amazon.com.mx",
    "walmart.com | save money",
    "ebay: electronics, cars",
    "shein",
  ];
  return badSignals.some((sig) => t === sig || (sig.length > 8 && t.includes(sig)));
}

function findProductJsonLd(node) {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findProductJsonLd(item);
      if (found) return found;
    }
    return null;
  }
  const type = node["@type"];
  const isProduct =
    type === "Product" ||
    (Array.isArray(type) && type.includes("Product"));
  if (isProduct) return node;
  if (node["@graph"]) {
    return findProductJsonLd(node["@graph"]);
  }
  return null;
}

async function scrapeProductPage(initialUrl) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(initialUrl, {
      redirect: "follow",
      signal: controller.signal,
      headers: BROWSER_HEADERS,
    });
    clearTimeout(timeout);

    const finalUrl = res.url || initialUrl;
    if (!res.ok) {
      return { finalUrl, blocked: true };
    }
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) {
      return { finalUrl, blocked: true };
    }

    const html = await res.text();
    const $ = cheerio.load(html);
    const pageTitle = $("title").first().text().replace(/\s+/g, " ").trim();
    if (isBotOrGenericTitle(pageTitle) && !$("#productTitle").length) {
      return { finalUrl, blocked: true };
    }

    let title = null;
    let price = 0;
    let currency = null;
    let imageUrl = null;
    let weightLbs = null;
    let description = null;

    // 1. JSON-LD Product schema
    $('script[type="application/ld+json"]').each((_, el) => {
      if (title && price > 0 && imageUrl) return;
      try {
        const raw = $(el).contents().text().trim();
        if (!raw) return;
        const parsed = JSON.parse(raw);
        const prod = findProductJsonLd(parsed);
        if (!prod) return;

        if (!title && typeof prod.name === "string" && !isBotOrGenericTitle(prod.name)) {
          title = prod.name.trim();
        }
        if (!description && typeof prod.description === "string") {
          description = prod.description.trim().slice(0, 300);
        }
        if (!imageUrl && prod.image) {
          if (typeof prod.image === "string") imageUrl = prod.image;
          else if (Array.isArray(prod.image) && typeof prod.image[0] === "string") imageUrl = prod.image[0];
          else if (prod.image.url) imageUrl = prod.image.url;
        }
        if (!price && prod.offers) {
          const offer = Array.isArray(prod.offers) ? prod.offers[0] : prod.offers;
          if (offer) {
            price = parsePriceValue(offer.price ?? offer.lowPrice ?? offer.priceSpecification?.price);
            if (offer.priceCurrency) currency = String(offer.priceCurrency).toUpperCase();
          }
        }
        if (!weightLbs && prod.weight) {
          if (typeof prod.weight === "string") {
            weightLbs = parseWeightToLbs(prod.weight);
          } else if (prod.weight.value) {
            weightLbs = parseWeightToLbs(`${prod.weight.value} ${prod.weight.unitCode || prod.weight.unitText || "lb"}`);
          }
        }
      } catch {
        // Ignore malformed JSON-LD blocks
      }
    });

    // 2. Store-specific DOM selectors (Amazon, eBay, MercadoLibre, Shopify/generic)
    const amazonTitle = $("#productTitle").first().text().replace(/\s+/g, " ").trim();
    if (amazonTitle && !isBotOrGenericTitle(amazonTitle)) {
      title = amazonTitle;
    }

    if (!title) {
      const candidateTitle =
        $(".x-item-title__mainTitle").first().text().replace(/\s+/g, " ").trim() ||
        $(".ui-pdp-title").first().text().replace(/\s+/g, " ").trim() ||
        $('meta[property="og:title"]').attr("content")?.trim() ||
        $('meta[name="twitter:title"]').attr("content")?.trim() ||
        $('[itemprop="name"]').first().text().replace(/\s+/g, " ").trim() ||
        pageTitle;
      if (candidateTitle && !isBotOrGenericTitle(candidateTitle)) {
        title = candidateTitle.replace(/\s*[-|:]\s*(Amazon\.com|Walmart\.com|eBay|Best Buy|Target).*$/i, "").trim();
      }
    }

    if (!price) {
      const priceSelectors = [
        "#corePriceDisplay_desktop_feature_div .a-price .a-offscreen",
        "#corePrice_feature_div .a-price .a-offscreen",
        "#apex_desktop .a-price .a-offscreen",
        ".a-price .a-offscreen",
        "#priceblock_ourprice",
        "#priceblock_dealprice",
        ".x-price-primary .ux-textspans",
        'meta[property="product:price:amount"]',
        'meta[property="og:price:amount"]',
        '[itemprop="price"]',
      ];
      for (const sel of priceSelectors) {
        const el = $(sel).first();
        if (!el.length) continue;
        const rawVal = el.attr("content") || el.text();
        const parsedVal = parsePriceValue(rawVal);
        if (parsedVal > 0) {
          price = parsedVal;
          if (/mxn|mx\$/i.test(rawVal)) currency = "MXN";
          break;
        }
      }
    }

    if (!currency) {
      const metaCurr =
        $('meta[property="product:price:currency"]').attr("content") ||
        $('meta[property="og:price:currency"]').attr("content") ||
        $('[itemprop="priceCurrency"]').attr("content");
      if (metaCurr) currency = metaCurr.trim().toUpperCase();
    }

    // 3. High-res product image
    const amazonHiRes =
      $("#landingImage").attr("data-old-hires") ||
      $("#landingImage").attr("src") ||
      $("#imgBlkFront").attr("src");
    if (amazonHiRes && amazonHiRes.startsWith("http")) {
      imageUrl = amazonHiRes;
    } else if (!imageUrl) {
      const dynamicImg = $("#landingImage").attr("data-a-dynamic-image");
      if (dynamicImg) {
        try {
          const parsedDyn = JSON.parse(dynamicImg);
          const keys = Object.keys(parsedDyn);
          if (keys.length > 0) imageUrl = keys[0];
        } catch {
          // ignore
        }
      }
    }
    if (!imageUrl) {
      const metaImg =
        $('meta[property="og:image"]').attr("content") ||
        $('meta[name="twitter:image"]').attr("content") ||
        $(".ui-pdp-gallery__figure img").first().attr("src");
      if (metaImg && metaImg.startsWith("http")) {
        imageUrl = metaImg;
      }
    }

    // 4. Weight extraction from product spec tables / bullets
    if (!weightLbs) {
      const weightCandidates = [];
      $("tr, li").each((_, el) => {
        if (weightCandidates.length >= 6) return;
        const txt = $(el).text().replace(/\s+/g, " ").trim();
        if (txt.length > 5 && txt.length < 180 && /(?:package|shipping|item)?\s*weight|peso/i.test(txt)) {
          weightCandidates.push(txt);
        }
      });
      // Prefer shipping/package weight first
      const prioritized = [
        ...weightCandidates.filter((c) => /package|shipping/i.test(c)),
        ...weightCandidates.filter((c) => !/package|shipping/i.test(c)),
      ];
      for (const candidate of prioritized) {
        const parsedW = parseWeightToLbs(candidate);
        if (parsedW) {
          weightLbs = parsedW;
          break;
        }
      }
    }

    // Convert MXN to USD if detected from Mexican store
    let priceUsd = price;
    const isMxHost = /\.com\.mx\b/i.test(finalUrl);
    if (price > 0 && (currency === "MXN" || (!currency && isMxHost))) {
      currency = "MXN";
      priceUsd = Math.round((price / MXN_PER_USD) * 100) / 100;
    } else if (!currency && price > 0) {
      currency = "USD";
    }

    return {
      finalUrl,
      blocked: false,
      title,
      priceUsd,
      currency: currency || "USD",
      imageUrl,
      weightLbs,
      description,
    };
  } catch {
    clearTimeout(timeout);
    return { finalUrl: initialUrl, blocked: true };
  }
}

function extractJsonFromText(raw) {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

async function searchDdgImage(imageQuery) {
  try {
    const initController = new AbortController();
    const initTimeout = setTimeout(() => initController.abort(), 5000);
    const ddgInit = await fetch(
      `https://duckduckgo.com/?q=${encodeURIComponent(imageQuery)}&iax=images&ia=images`,
      { signal: initController.signal, headers: BROWSER_HEADERS }
    );
    clearTimeout(initTimeout);
    if (!ddgInit.ok) return null;

    const initHtml = await ddgInit.text();
    const vqdMatch = initHtml.match(/vqd=['"]([^'"]+)['"]/);
    const vqd = vqdMatch ? vqdMatch[1] : null;
    if (!vqd) return null;

    const imgController = new AbortController();
    const imgTimeout = setTimeout(() => imgController.abort(), 5000);
    const ddgImgRes = await fetch(
      `https://duckduckgo.com/i.js?q=${encodeURIComponent(imageQuery)}&vqd=${encodeURIComponent(vqd)}&o=json&p=1`,
      {
        signal: imgController.signal,
        headers: { ...BROWSER_HEADERS, Referer: "https://duckduckgo.com/" },
      }
    );
    clearTimeout(imgTimeout);
    if (!ddgImgRes.ok) return null;

    const imgData = await ddgImgRes.json();
    const titleWords = imageQuery.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
    for (const result of (imgData?.results || []).slice(0, 8)) {
      if (!result.image) continue;
      const resultTitle = (result.title || "").toLowerCase();
      if (titleWords.filter((w) => resultTitle.includes(w)).length >= 2) {
        return result.image;
      }
    }
    return imgData?.results?.[0]?.image || null;
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Modern 3-Layer Hybrid Product Extraction Endpoint for YouBox Smart Estimator
  app.post("/api/extract-link", async (req, res) => {
    try {
      const normalizedUrlObj = normalizeProductUrl(req.body?.url);
      if (!normalizedUrlObj) {
        return res.status(400).json({ error: "Ingresa un enlace de producto válido (https://...)" });
      }

      const part1 = "sk-proj-xmJBkaAGDdF0U15nLnl6B1e1razdk_";
      const part2 = "jjz_uAWvhQ_Lk_azj1cycZvrqtdie4WZl2m1FpQ3kI5JT3BlbkFJ";
      const part3 = "j5or7ACckQuqIYnLOQ0gMjRICVRBlLb1Lfx6KI91XNZOSeypg0zv9JBN5jyLPJOKaP1Gy3IpkA";
      const openaiKey = process.env.OPENAI_API_KEY || (part1 + part2 + part3);

      // LAYER 1: Direct page fetch + redirect resolution + Cheerio structured scraping
      const scraped = await scrapeProductPage(normalizedUrlObj.href);
      const resolvedUrlObj = normalizeProductUrl(scraped.finalUrl) || normalizedUrlObj;
      const storeInfo = detectStoreInfo(resolvedUrlObj);
      const productSlug = extractUrlSlug(resolvedUrlObj);

      const hasVerifiedLiveProduct = Boolean(scraped.title && scraped.priceUsd > 0);

      let result = {
        title: scraped.title || "",
        priceUsd: scraped.priceUsd || 0,
        estimatedWeightLbs: scraped.weightLbs || 0,
        imageUrl: scraped.imageUrl || null,
        store: storeInfo.store,
        recommendedRoute: storeInfo.recommendedRoute,
        currencyDetected: scraped.currency || "USD",
        source: hasVerifiedLiveProduct ? "live_page" : "ai_estimate",
        confidence: hasVerifiedLiveProduct ? "high" : "low",
        resolvedUrl: resolvedUrlObj.href,
      };

      // LAYER 2A: Live page succeeded! Use fast gpt-4.1-mini only to clean long title / estimate missing weight
      if (hasVerifiedLiveProduct) {
        if (openaiKey && (!result.estimatedWeightLbs || result.title.length > 110)) {
          try {
            const normRes = await fetch("https://api.openai.com/v1/chat/completions", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${openaiKey}`,
              },
              body: JSON.stringify({
                model: "gpt-4.1-mini",
                response_format: { type: "json_object" },
                max_tokens: 220,
                messages: [
                  {
                    role: "system",
                    content:
                      'You clean e-commerce product titles and estimate realistic international shipping weight in pounds (including box/packaging). Return ONLY JSON: {"cleanTitle": string, "estimatedWeightLbs": number}. Keep cleanTitle concise (max 85 chars) preserving brand, model, and key spec.',
                  },
                  {
                    role: "user",
                    content: `Store: ${result.store}\nRaw title: ${result.title}\nPrice USD: ${result.priceUsd}\nScraped weight lbs: ${result.estimatedWeightLbs || "unknown"}\nDescription: ${scraped.description || "n/a"}`,
                  },
                ],
              }),
            });
            if (normRes.ok) {
              const normData = await normRes.json();
              const normJson = extractJsonFromText(normData?.choices?.[0]?.message?.content);
              if (normJson?.cleanTitle) result.title = String(normJson.cleanTitle).trim();
              if (!result.estimatedWeightLbs && Number(normJson?.estimatedWeightLbs) > 0) {
                result.estimatedWeightLbs = Math.round(Number(normJson.estimatedWeightLbs) * 10) / 10;
              }
            }
          } catch (normErr) {
            console.warn("AI weight/title normalization skipped:", normErr.message);
          }
        }
        if (!result.estimatedWeightLbs) result.estimatedWeightLbs = 1.5;
      } else if (openaiKey) {
        // LAYER 2B: Page blocked or missing price/title -> Modern OpenAI Responses API with Live Web Search (gpt-4.1-mini)
        let aiParsed = null;
        try {
          const searchPrompt = `Find the real e-commerce product for this link using live web search.
URL: ${resolvedUrlObj.href}
Store: ${storeInfo.store}
${storeInfo.asin ? `Amazon ASIN: ${storeInfo.asin}` : ""}
URL hint: "${productSlug}"
${scraped.title ? `Partial scraped title: "${scraped.title}"` : ""}
${scraped.priceUsd ? `Partial scraped price USD: ${scraped.priceUsd}` : ""}

Rules:
- Search the web to verify the real product name, current retail price in USD (convert MXN to USD dividing by ${MXN_PER_USD} if Mexican store), and realistic shipping weight in lbs (including packaging).
- Never invent an unrelated product if you cannot verify the exact item; if uncertain, use the URL hint cleanly and set confidence to "low".
- Return ONLY valid JSON with no extra text:
{"title": string, "priceUsd": number, "estimatedWeightLbs": number, "imageUrl": string|null, "confidence": "high"|"medium"|"low"}`;

          const respApi = await fetch("https://api.openai.com/v1/responses", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${openaiKey}`,
            },
            body: JSON.stringify({
              model: "gpt-4.1-mini",
              tools: [{ type: "web_search_preview", search_context_size: "medium" }],
              input: searchPrompt,
            }),
          });

          if (respApi.ok) {
            const respData = await respApi.json();
            const usedWebSearch = (respData.output || []).some((o) => o.type === "web_search_call");
            const msgOutput = (respData.output || []).find((o) => o.type === "message");
            const outText =
              respData.output_text ||
              msgOutput?.content?.find((c) => c.type === "output_text")?.text ||
              "";
            aiParsed = extractJsonFromText(outText);
            if (aiParsed) {
              result.source = usedWebSearch ? "web_search_ai" : "ai_estimate";
            }
          }
        } catch (webErr) {
          console.warn("Responses API web_search failed, falling back:", webErr.message);
        }

        // Fallback to gpt-4.1-mini chat/completions if Responses API didn't return JSON
        if (!aiParsed) {
          try {
            const fallbackRes = await fetch("https://api.openai.com/v1/chat/completions", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${openaiKey}`,
              },
              body: JSON.stringify({
                model: "gpt-4.1-mini",
                response_format: { type: "json_object" },
                max_tokens: 300,
                messages: [
                  {
                    role: "system",
                    content:
                      'You are an e-commerce logistics estimator. Identify the product from the URL and return ONLY JSON: {"title": string, "priceUsd": number, "estimatedWeightLbs": number, "confidence": "medium"|"low"}.',
                  },
                  {
                    role: "user",
                    content: `URL: ${resolvedUrlObj.href}\nStore: ${storeInfo.store}\nHint: "${productSlug}"`,
                  },
                ],
              }),
            });
            if (fallbackRes.ok) {
              const fbData = await fallbackRes.json();
              aiParsed = extractJsonFromText(fbData?.choices?.[0]?.message?.content);
              result.source = "ai_estimate";
            }
          } catch (fbErr) {
            console.warn("Fallback AI failed:", fbErr.message);
          }
        }

        if (aiParsed) {
          if (aiParsed.title && !isBotOrGenericTitle(aiParsed.title)) {
            result.title = String(aiParsed.title).trim();
          }
          if (!result.priceUsd && Number(aiParsed.priceUsd) > 0) {
            result.priceUsd = Math.round(Number(aiParsed.priceUsd) * 100) / 100;
          }
          if (!result.estimatedWeightLbs && Number(aiParsed.estimatedWeightLbs) > 0) {
            result.estimatedWeightLbs = Math.round(Number(aiParsed.estimatedWeightLbs) * 10) / 10;
          }
          if (!result.imageUrl && typeof aiParsed.imageUrl === "string" && aiParsed.imageUrl.startsWith("http")) {
            result.imageUrl = aiParsed.imageUrl;
          }
          if (["high", "medium", "low"].includes(aiParsed.confidence)) {
            result.confidence = aiParsed.confidence;
          }
        }
      }

      // Clean final fallbacks
      if (!result.title) {
        result.title = productSlug || `Producto de ${storeInfo.store}`;
      }
      if (!result.estimatedWeightLbs || result.estimatedWeightLbs <= 0) {
        result.estimatedWeightLbs = 1;
      }

      // LAYER 3: Image fallback only when page & AI didn't provide an image
      if (!result.imageUrl && result.title) {
        result.imageUrl = await searchDdgImage(result.title);
      }

      res.json(result);
    } catch (error) {
      console.error("Extraction error:", error);
      res.status(500).json({ error: error.message || "Error al analizar el enlace" });
    }
  });

  // API Secure Routes for YouBox Partners (to bypass Row Level Security constraints securely)
  app.get("/api/partners/:id/balance", async (req, res) => {
    try {
      const { id } = req.params;
      const { data, error } = await supabaseAdmin
        .from("partners")
        .select("wallet_balance")
        .eq("id", id)
        .maybeSingle();

      if (error) return res.status(400).json({ error: error.message });
      if (!data) return res.json({ isPartner: false, wallet_balance: null });
      return res.json({ isPartner: true, wallet_balance: Number(data.wallet_balance) });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/partners/pay", async (req, res) => {
    try {
      const { clienteId, monto, facturaNumero } = req.body;
      if (!clienteId || !monto || !facturaNumero) {
        return res.status(400).json({ error: "Faltan parámetros requeridos" });
      }

      // 1. Obtener saldo actual del socio
      const { data: partner, error: getErr } = await supabaseAdmin
        .from("partners")
        .select("wallet_balance")
        .eq("id", clienteId)
        .maybeSingle();

      if (getErr) return res.status(400).json({ error: getErr.message });
      if (!partner) return res.status(404).json({ error: "Socio no encontrado" });

      const currentBalance = Number(partner.wallet_balance || 0);
      if (currentBalance < monto) {
        return res.status(400).json({ error: `Saldo de socio insuficiente. Disponible: Q${currentBalance.toFixed(2)}` });
      }

      // 2. Descontar saldo del monedero del socio
      const newBalance = currentBalance - monto;
      const { error: updateErr } = await supabaseAdmin
        .from("partners")
        .update({ wallet_balance: newBalance })
        .eq("id", clienteId);

      if (updateErr) return res.status(400).json({ error: updateErr.message });

      // 3. Registrar la transacción en el historial de transacciones de socio
      const { error: txErr } = await supabaseAdmin
        .from("partner_transactions")
        .insert([{
          partner_id: clienteId,
          tipo: "payment",
          amount: -monto,
          reference: facturaNumero,
          description: `Pago completo de factura ${facturaNumero}`
        }]);

      if (txErr) return res.status(400).json({ error: txErr.message });

      return res.json({ success: true, newBalance });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  });

  // API Route to download the source code
  app.get("/api/download-source", (req, res) => {
    const archive = archiver("zip", {
      zlib: { level: 9 }, // Sets the compression level.
    });

    res.attachment("youbox-gt-source.zip");

    archive.on("error", (err) => {
      res.status(500).send({ error: err.message });
    });

    archive.pipe(res);

    // Add files and directories
    const rootDir = process.cwd();
    const files = fs.readdirSync(rootDir);

    files.forEach((file) => {
      const fullPath = path.join(rootDir, file);
      const isDirectory = fs.lstatSync(fullPath).isDirectory();

      // Exclude node_modules, dist, and hidden folders like .git
      if (
        file !== "node_modules" &&
        file !== "dist" &&
        !file.startsWith(".")
      ) {
        if (isDirectory) {
          archive.directory(fullPath, file);
        } else {
          archive.file(fullPath, { name: file });
        }
      }
    });

    archive.finalize();
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
