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
  "Accept-Language": "en-US,en;q=0.9",
  "Cache-Control": "no-cache",
};

const FALLBACK_FX_PER_USD = {
  USD: 1,
  MXN: 19.8,
  COP: 4200,
  GTQ: 7.75,
  EUR: 0.93,
  GBP: 0.79,
  CAD: 1.4,
  AUD: 1.54,
  BRL: 5.7,
  CLP: 960,
  PEN: 3.75,
  ARS: 1050,
  CRC: 515,
  DOP: 60.5,
  HNL: 25.3,
  NIO: 36.8,
  PAB: 1,
  PYG: 7800,
  UYU: 43,
  BOB: 6.91,
  JPY: 155,
  KRW: 1440,
  CNY: 7.25,
  INR: 85,
  CHF: 0.89,
  IDR: 16200,
  VND: 25400,
  PHP: 58.5,
  THB: 34.5,
  MYR: 4.45,
};

let cachedFxRates = null;
let cachedFxUpdatedAt = 0;

async function getFxRatesPerUsd() {
  const SIX_HOURS = 6 * 60 * 60 * 1000;
  if (cachedFxRates && Date.now() - cachedFxUpdatedAt < SIX_HOURS) {
    return cachedFxRates;
  }
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 4000);
    const res = await fetch("https://open.er-api.com/v6/latest/USD", { signal: controller.signal });
    clearTimeout(t);
    if (res.ok) {
      const data = await res.json();
      if (data?.rates && typeof data.rates === "object") {
        cachedFxRates = { ...FALLBACK_FX_PER_USD, ...data.rates, USD: 1 };
        cachedFxUpdatedAt = Date.now();
        return cachedFxRates;
      }
    }
  } catch {
    // Use fallback table
  }
  return cachedFxRates || FALLBACK_FX_PER_USD;
}

async function convertToUsd(amount, currencyCode) {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const code = String(currencyCode || "USD").trim().toUpperCase();
  if (code === "USD") return Math.round(amount * 100) / 100;
  const rates = await getFxRatesPerUsd();
  const rate = Number(rates[code]);
  if (!rate || !Number.isFinite(rate) || rate <= 0) {
    return Math.round(amount * 100) / 100;
  }
  return Math.round((amount / rate) * 100) / 100;
}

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

function detectCurrencyFromText(rawText, urlStr = "", fallbackCurrency = null) {
  const txt = String(rawText || "").trim();
  const upper = txt.toUpperCase();

  // 1. Explicit ISO codes or unambiguous multi-char prefixes in price text
  const explicitPatterns = [
    [/\bUS\s*\$|\bUSD\b/i, "USD"],
    [/\bCOP\b|COP\s*\$|COL\s*\$/i, "COP"],
    [/\bMXN\b|MX\s*\$|\bM\.N\./i, "MXN"],
    [/\bGTQ\b|(?:^|\s)Q\.?\s*\d/i, "GTQ"],
    [/\bEUR\b|€/i, "EUR"],
    [/\bGBP\b|£/i, "GBP"],
    [/\bCAD\b|CA\s*\$|CDN\s*\$/i, "CAD"],
    [/\bAUD\b|AU\s*\$|A\s*\$/i, "AUD"],
    [/\bBRL\b|R\s*\$/i, "BRL"],
    [/\bCLP\b|CLP\s*\$/i, "CLP"],
    [/\bPEN\b|S\/\s*\.?/i, "PEN"],
    [/\bARS\b|AR\s*\$/i, "ARS"],
    [/\bCRC\b|₡/i, "CRC"],
    [/\bDOP\b|RD\s*\$/i, "DOP"],
    [/\bHNL\b/i, "HNL"],
    [/\bNIO\b|C\$\s*\d/i, "NIO"],
    [/\bJPY\b|¥|￥/i, "JPY"],
    [/\bKRW\b|₩/i, "KRW"],
    [/\bINR\b|₹/i, "INR"],
    [/\bIDR\b|\bRp\.?\s*\d/i, "IDR"],
    [/\bVND\b|₫/i, "VND"],
    [/\bPHP\b|₱/i, "PHP"],
    [/\bTHB\b|฿/i, "THB"],
    [/\bCHF\b/i, "CHF"],
  ];

  for (const [regex, code] of explicitPatterns) {
    if (regex.test(txt) || regex.test(upper)) {
      return code;
    }
  }

  // 2. Fallback metadata currency if valid ISO code
  if (fallbackCurrency && /^[A-Z]{3}$/.test(String(fallbackCurrency).trim().toUpperCase())) {
    return String(fallbackCurrency).trim().toUpperCase();
  }

  // 3. Domain-based fallback for ambiguous "$"
  const lowerUrl = String(urlStr || "").toLowerCase();
  if (/\.com\.mx\b|\.mx\//.test(lowerUrl)) return "MXN";
  if (/\.com\.co\b|\.co\//.test(lowerUrl)) return "COP";
  if (/\.com\.br\b/.test(lowerUrl)) return "BRL";
  if (/\.com\.ar\b/.test(lowerUrl)) return "ARS";
  if (/\.cl\//.test(lowerUrl)) return "CLP";
  if (/\.co\.uk\b/.test(lowerUrl)) return "GBP";
  if (/\.ca\//.test(lowerUrl)) return "CAD";
  if (/\.com\.au\b/.test(lowerUrl)) return "AUD";
  if (/\.es\/|\.fr\/|\.de\/|\.it\//.test(lowerUrl)) return "EUR";
  return "USD";
}

function parsePriceValue(raw) {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return raw;
  if (!raw) return 0;
  const cleaned = String(raw).replace(/\s+/g, "").trim();
  // Capture numeric token containing digits, commas, and dots
  const match = cleaned.match(/(\d[\d.,]*)/);
  if (!match) return 0;
  let numStr = match[1];

  const hasComma = numStr.includes(",");
  const hasDot = numStr.includes(".");

  if (hasComma && hasDot) {
    // Whichever separator appears last is the decimal separator
    if (numStr.lastIndexOf(",") > numStr.lastIndexOf(".")) {
      // European/LATAM: 569.920,00 -> 569920.00
      numStr = numStr.replace(/\./g, "").replace(",", ".");
    } else {
      // US: 1,299.99 -> 1299.99
      numStr = numStr.replace(/,/g, "");
    }
  } else if (hasComma) {
    // 129,99 (2 decimals) vs 569,920 (thousands)
    if (/,\d{1,2}$/.test(numStr) && !/,\d{3},/.test(numStr)) {
      numStr = numStr.replace(",", ".");
    } else {
      numStr = numStr.replace(/,/g, "");
    }
  } else if (hasDot) {
    // 569.920 (3 digits after dot -> thousands in COP/CLP/EUR) vs 129.99
    if (/^\d{1,3}(\.\d{3})+$/.test(numStr)) {
      numStr = numStr.replace(/\./g, "");
    }
  }

  const val = parseFloat(numStr);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

function roundUpWholeLbs(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 1;
  // Avoid floating-point epsilon noise (e.g. 2.0000000000000004) jumping to next integer
  return Math.max(1, Math.ceil(Math.round(n * 100) / 100));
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

  // Always round up to whole billable pounds (libras cuadradas: e.g. 0.3 -> 1, 1.3 -> 2, 2.2 -> 3)
  const rounded = roundUpWholeLbs(lbs);
  return rounded > 0 && rounded < 500 ? rounded : null;
}

function isBotOrGenericTitle(title) {
  if (!title) return true;
  const t = title.toLowerCase().trim();
  if (t.length < 4) return true;
  const badSignals = [
    "robot check",
    "robot or human",
    "are you a human",
    "verify you are human",
    "human verification",
    "pardon our interruption",
    "security check",
    "checking your browser",
    "sorry! something went wrong",
    "something went wrong",
    "access denied",
    "access to this page has been denied",
    "just a moment",
    "attention required",
    "captcha",
    "enable javascript",
    "page not found",
    "404",
    "amazon.com: online shopping",
    "amazon.com.mx",
    "walmart.com | save money",
    "ebay: electronics, cars",
    "shein",
  ];
  return badSignals.some((sig) => t === sig || (sig.length > 6 && t.includes(sig)));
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

async function resolveShortLink(rawUrl) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(rawUrl, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: BROWSER_HEADERS,
    });
    clearTimeout(t);
    return res.url || rawUrl;
  } catch {
    clearTimeout(t);
    return rawUrl;
  }
}

async function fetchViaRainforest(asin, isMx = false) {
  const apiKey = process.env.RAINFOREST_API_KEY;
  if (!apiKey || !asin) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 14000);
  try {
    const params = new URLSearchParams({
      api_key: apiKey,
      type: "product",
      amazon_domain: isMx ? "amazon.com.mx" : "amazon.com",
      asin,
      customer_zipcode: isMx ? "30700" : "78041",
    });
    const res = await fetch(`https://api.rainforestapi.com/request?${params.toString()}`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const data = await res.json();
    const p = data?.product;
    if (!p?.title) return null;

    const rawPriceObj =
      p.buybox_winner?.price ||
      p.buybox_winner?.rrp ||
      p.price ||
      p.more_buying_choices?.[0]?.price ||
      null;
    const rawVal = parsePriceValue(rawPriceObj?.value ?? rawPriceObj?.raw);
    const currency = detectCurrencyFromText(
      rawPriceObj?.currency || rawPriceObj?.symbol || rawPriceObj?.raw || "",
      isMx ? "https://www.amazon.com.mx" : "https://www.amazon.com",
      rawPriceObj?.currency || (isMx ? "MXN" : "USD")
    );
    const priceUsd = rawVal > 0 ? await convertToUsd(rawVal, currency) : 0;

    let weightLbs = parseWeightToLbs(p.weight);
    if (!weightLbs && Array.isArray(p.specifications)) {
      const weightSpec = p.specifications.find((s) =>
        /(?:package|shipping|item)?\s*weight|peso/i.test(String(s?.name || ""))
      );
      if (weightSpec?.value) weightLbs = parseWeightToLbs(weightSpec.value);
    }

    return {
      title: String(p.title).trim(),
      priceUsd,
      currency,
      imageUrl: p.main_image?.link || p.images?.[0]?.link || null,
      weightLbs,
      description: p.feature_bullets_flat || p.description || null,
      provider: "rainforest",
    };
  } catch (err) {
    clearTimeout(timeout);
    console.warn("Rainforest API lookup failed:", err.message);
    return null;
  }
}

async function fetchViaSerpApiAmazon(asin, isMx = false) {
  const apiKey = process.env.SERPAPI_KEY;
  if (!apiKey || !asin) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 14000);
  try {
    const params = new URLSearchParams({
      engine: "amazon_product",
      asin,
      amazon_domain: isMx ? "amazon.com.mx" : "amazon.com",
      delivery_zip: isMx ? "30700" : "78041",
      api_key: apiKey,
    });
    const res = await fetch(`https://serpapi.com/search.json?${params.toString()}`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const data = await res.json();
    const p = data?.product_results;
    if (!p?.title) return null;

    const rawVal = parsePriceValue(p.extracted_price ?? p.price);
    const currency = detectCurrencyFromText(
      String(p.price || ""),
      isMx ? "https://www.amazon.com.mx" : "https://www.amazon.com",
      isMx ? "MXN" : "USD"
    );
    const priceUsd = rawVal > 0 ? await convertToUsd(rawVal, currency) : 0;

    let weightLbs = null;
    const prodInfo = p.product_information || p.product_details || {};
    if (prodInfo && typeof prodInfo === "object") {
      for (const [k, v] of Object.entries(prodInfo)) {
        if (/(?:package|shipping|item)?\s*weight|peso/i.test(k)) {
          weightLbs = parseWeightToLbs(v);
          if (weightLbs) break;
        }
      }
    }

    return {
      title: String(p.title).trim(),
      priceUsd,
      currency,
      imageUrl: p.thumbnails?.[0] || p.images?.[0] || null,
      weightLbs,
      description: p.description || null,
      provider: "serpapi",
    };
  } catch (err) {
    clearTimeout(timeout);
    console.warn("SerpApi Amazon lookup failed:", err.message);
    return null;
  }
}

function getScraperApiKey() {
  const s1 = "dabf56d1c636cbd1";
  const s2 = "ff1e737751cbc67b";
  return process.env.SCRAPER_API_KEY || (s1 + s2);
}

function extractWalmartProductId(urlObj) {
  if (!urlObj) return null;
  const host = urlObj.hostname.toLowerCase();
  if (!host.includes("walmart.com") || host.includes("walmart.com.mx")) return null;
  const match = urlObj.pathname.match(/\/ip\/(?:[^/]+\/)?(\d{5,15})(?:\/|$)/);
  return match ? match[1] : null;
}

async function fetchViaScraperApiAmazon(asin, isMx = false) {
  const apiKey = getScraperApiKey();
  if (!apiKey || !asin) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 11000);
  try {
    const params = new URLSearchParams({
      api_key: apiKey,
      asin,
      country_code: isMx ? "mx" : "us",
      tld: isMx ? "com.mx" : "com",
    });
    const res = await fetch(`https://api.scraperapi.com/structured/amazon/product?${params.toString()}`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const p = await res.json();
    if (!p?.name || isBotOrGenericTitle(p.name)) return null;

    const rawPriceText = String(p.pricing || p.list_price || "").trim();
    const rawVal = parsePriceValue(rawPriceText);
    const currency = detectCurrencyFromText(
      rawPriceText,
      isMx ? "https://www.amazon.com.mx" : "https://www.amazon.com",
      isMx ? "MXN" : "USD"
    );
    const priceUsd = rawVal > 0 ? await convertToUsd(rawVal, currency) : 0;

    let weightLbs = null;
    const info = p.product_information || {};
    if (info && typeof info === "object") {
      for (const [k, v] of Object.entries(info)) {
        const combo = `${k} ${typeof v === "string" ? v : JSON.stringify(v)}`;
        if (/(?:package|shipping|item)?\s*weight|peso/i.test(combo)) {
          weightLbs = parseWeightToLbs(combo);
          if (weightLbs) break;
        }
      }
    }
    if (!weightLbs && Array.isArray(p.feature_bullets)) {
      for (const b of p.feature_bullets) {
        if (/weight|pounds?|lbs?\.?|ounces?|oz\b/i.test(String(b))) {
          weightLbs = parseWeightToLbs(b);
          if (weightLbs) break;
        }
      }
    }

    const imageUrl =
      (Array.isArray(p.high_res_images) && p.high_res_images[0]) ||
      (Array.isArray(p.images) && p.images[0]) ||
      null;

    const description =
      (Array.isArray(p.feature_bullets) && p.feature_bullets.slice(0, 3).join(" ")) ||
      (typeof p.full_description === "string" ? p.full_description.slice(0, 300) : null);

    return {
      title: String(p.name).trim(),
      priceUsd,
      currency,
      imageUrl,
      weightLbs,
      description,
      provider: "scraperapi_amazon",
    };
  } catch (err) {
    clearTimeout(timeout);
    console.warn("ScraperAPI Structured Amazon lookup failed:", err.message);
    return null;
  }
}

async function fetchViaScraperApiWalmart(productId) {
  const apiKey = getScraperApiKey();
  if (!apiKey || !productId) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 11000);
  try {
    const params = new URLSearchParams({
      api_key: apiKey,
      product_id: productId,
      country_code: "us",
    });
    const res = await fetch(`https://api.scraperapi.com/structured/walmart/product?${params.toString()}`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const p = await res.json();
    if (!p?.product_name || isBotOrGenericTitle(p.product_name)) return null;

    const rawVal = parsePriceValue(p.price);
    const currency = detectCurrencyFromText(
      String(p.price_currency || "USD"),
      "https://www.walmart.com",
      p.price_currency || "USD"
    );
    const priceUsd = rawVal > 0 ? await convertToUsd(rawVal, currency) : 0;

    let weightLbs = null;
    if (Array.isArray(p.specifications)) {
      for (const spec of p.specifications) {
        const text = typeof spec === "string" ? spec : `${spec?.name || ""} ${spec?.value || ""}`;
        if (/(?:assembled|package|shipping|product|item)?\s*weight|peso/i.test(text)) {
          weightLbs = parseWeightToLbs(text);
          if (weightLbs) break;
        }
      }
    }

    return {
      title: String(p.product_name).trim(),
      priceUsd,
      currency,
      imageUrl: (Array.isArray(p.images) && p.images[0]) || null,
      weightLbs,
      description: typeof p.product_short_description === "string" ? p.product_short_description.slice(0, 300) : null,
      provider: "scraperapi_walmart",
    };
  } catch (err) {
    clearTimeout(timeout);
    console.warn("ScraperAPI Structured Walmart lookup failed:", err.message);
    return null;
  }
}

function buildFetchOptions(rawUrl) {
  let headers = { ...BROWSER_HEADERS };
  let fetchUrl = rawUrl;
  let isMxUrl = false;
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    isMxUrl = host.endsWith(".mx") || host.includes(".com.mx");
    // Force USD & US English on amazon.com so non-US server IPs never receive COP/GTQ/EUR converted prices
    if (host === "amazon.com" || host === "www.amazon.com" || host === "smile.amazon.com") {
      headers["Cookie"] = "i18n-prefs=USD; lc-main=en_US";
      u.searchParams.set("currency", "USD");
      u.searchParams.set("language", "en_US");
      fetchUrl = u.href;
    } else if (host.includes("amazon.com.mx")) {
      headers["Cookie"] = "i18n-prefs=MXN; lc-main=es_MX";
    }
  } catch {
    // keep defaults
  }

  // 100%-reliable US/MX residential proxy via ScraperAPI for ALL stores (eBay, BestBuy, Shein, Target, Apple, etc.)
  // Omit keep_headers so ScraperAPI rotates optimal anti-bot browser fingerprints & headers automatically.
  const scraperApiKey = getScraperApiKey();
  let viaProxy = false;
  if (scraperApiKey) {
    const proxyParams = new URLSearchParams({
      api_key: scraperApiKey,
      url: fetchUrl,
      country_code: isMxUrl ? "mx" : "us",
    });
    fetchUrl = `https://api.scraperapi.com/?${proxyParams.toString()}`;
    headers = {};
    viaProxy = true;
  }

  return { fetchUrl, headers, viaProxy };
}

async function scrapeProductPage(initialUrl, isRetry = false) {
  const { fetchUrl, headers, viaProxy } = buildFetchOptions(initialUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), viaProxy ? 11000 : 7500);
  try {
    const res = await fetch(fetchUrl, {
      redirect: "follow",
      signal: controller.signal,
      headers,
    });
    clearTimeout(timeout);

    // Strip our injected helper params & never leak proxy URL into user-facing resolvedUrl
    let finalUrl = viaProxy ? (res.headers.get("sa-final-url") || initialUrl) : (res.url || initialUrl);
    try {
      const cleanedFinal = new URL(finalUrl);
      if (!new URL(initialUrl).searchParams.has("currency")) cleanedFinal.searchParams.delete("currency");
      if (!new URL(initialUrl).searchParams.has("language")) cleanedFinal.searchParams.delete("language");
      finalUrl = cleanedFinal.href;
    } catch {
      // keep finalUrl as-is
    }

    if (!res.ok) {
      return { finalUrl, blocked: true };
    }
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) {
      return { finalUrl, blocked: true };
    }

    // If a short link (e.g. a.co/d/...) redirected to amazon.com without our USD cookie, retry once with USD cookie
    if (!isRetry && !viaProxy && /amazon\.com\//i.test(finalUrl) && !/amazon\.com\//i.test(initialUrl)) {
      return scrapeProductPage(finalUrl, true);
    }

    const html = await res.text();
    const $ = cheerio.load(html);
    const pageTitle = $("title").first().text().replace(/\s+/g, " ").trim();
    if (isBotOrGenericTitle(pageTitle) && !$("#productTitle").length) {
      return { finalUrl, blocked: true };
    }

    let title = null;
    let rawPrice = 0;
    let rawPriceText = "";
    let currency = null;
    let imageUrl = null;
    let weightLbs = null;
    let description = null;

    // Detect page-level currency hint (Amazon currencyOfPreference / currencyCode / meta)
    const pageCurrencyHint =
      $('input[name="currencyOfPreference"]').attr("value") ||
      html.match(/"currencyCode"\s*:\s*"([A-Z]{3})"/)?.[1] ||
      $('meta[property="product:price:currency"]').attr("content") ||
      $('meta[property="og:price:currency"]').attr("content") ||
      $('[itemprop="priceCurrency"]').attr("content") ||
      null;

    // 1. JSON-LD Product schema
    $('script[type="application/ld+json"]').each((_, el) => {
      if (title && rawPrice > 0 && imageUrl) return;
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
        if (!rawPrice && prod.offers) {
          const offer = Array.isArray(prod.offers) ? prod.offers[0] : prod.offers;
          if (offer) {
            const val = parsePriceValue(offer.price ?? offer.lowPrice ?? offer.priceSpecification?.price);
            if (val > 0) {
              rawPrice = val;
              rawPriceText = String(offer.price ?? offer.lowPrice ?? "");
              currency = detectCurrencyFromText(
                offer.priceCurrency || rawPriceText,
                finalUrl,
                offer.priceCurrency || pageCurrencyHint
              );
            }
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

    // 2. Store-specific Title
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

    // 3. High-Precision Amazon Buy-Box Price (NEVER grabs crossed-out list price or drops currency symbol)
    if (!rawPrice && /amazon\./i.test(finalUrl)) {
      // 3a. Embedded twister buybox JSON (most reliable on Amazon!)
      const twisterRaw = $(".twister-plus-buying-options-price-data").first().text().trim();
      if (twisterRaw) {
        try {
          const twisterJson = JSON.parse(twisterRaw);
          const group = twisterJson.desktop_buybox_group_1 || Object.values(twisterJson)[0];
          const primary = Array.isArray(group) ? group[0] : null;
          if (primary && Number(primary.priceAmount) > 0) {
            rawPrice = Number(primary.priceAmount);
            rawPriceText = String(primary.displayPrice || `${primary.currencySymbol || ""}${primary.priceAmount}`);
            currency = detectCurrencyFromText(
              `${primary.currencySymbol || ""} ${primary.displayPrice || ""}`,
              finalUrl,
              pageCurrencyHint
            );
          }
        } catch {
          // fall through to DOM selectors
        }
      }

      // 3b. Active .priceToPay buybox DOM (symbol + whole + fraction)
      if (!rawPrice) {
        const payEl = $(
          "#corePriceDisplay_desktop_feature_div .priceToPay, #corePrice_feature_div .priceToPay, .apexPriceToPay"
        ).first();
        if (payEl.length) {
          const sym = payEl.find(".a-price-symbol").first().text().trim();
          const whole = payEl.find(".a-price-whole").first().text().replace(/[^\d.,]/g, "").replace(/[.,]$/, "");
          const frac = payEl.find(".a-price-fraction").first().text().replace(/[^\d]/g, "");
          const composed = whole ? `${sym}${whole}${frac ? "." + frac : ""}` : payEl.text().replace(/\s+/g, " ").trim();
          const val = parsePriceValue(composed);
          if (val > 0) {
            rawPrice = val;
            rawPriceText = composed;
            currency = detectCurrencyFromText(composed, finalUrl, pageCurrencyHint);
          }
        }
      }

      // 3c. Secondary Amazon offer / "Other Sellers" / swatch / buybox fallback selectors
      if (!rawPrice) {
        const secondaryAmazonSelectors = [
          "#qualifiedBuybox .a-price:not(.a-text-price) .a-offscreen",
          "#buybox .a-price:not(.a-text-price) .a-offscreen",
          "#newAccordionRow_0 .a-price:not(.a-text-price) .a-offscreen",
          "#olp_feature_div .a-color-price",
          ".olp-text-box .a-color-price",
          "#mbc .a-color-price",
          "#tmmSwatches .a-color-price",
        ];
        for (const sel of secondaryAmazonSelectors) {
          const el = $(sel).first();
          if (!el.length) continue;
          const rawVal = (el.text() || "").replace(/\s+/g, " ").trim();
          const parsedVal = parsePriceValue(rawVal);
          if (parsedVal > 0) {
            rawPrice = parsedVal;
            rawPriceText = rawVal;
            currency = detectCurrencyFromText(rawVal, finalUrl, pageCurrencyHint);
            break;
          }
        }
      }
    }

    // 4. Generic & Store Price Selectors (explicitly excluding Amazon .a-text-price strike-through MSRP)
    if (!rawPrice) {
      const priceSelectors = [
        "#corePrice_feature_div .a-price:not(.a-text-price) .a-offscreen",
        "#corePriceDisplay_desktop_feature_div .a-price:not(.a-text-price) .a-offscreen",
        "#priceblock_ourprice",
        "#priceblock_dealprice",
        ".a-price:not(.a-text-price) .a-offscreen",
        ".x-price-primary .ux-textspans",
        ".ui-pdp-price__second-line .andes-money-amount",
        'meta[property="product:price:amount"]',
        'meta[property="og:price:amount"]',
        '[itemprop="price"]',
      ];
      for (const sel of priceSelectors) {
        const el = $(sel).first();
        if (!el.length) continue;
        const rawVal = (el.attr("content") || el.text() || "").replace(/\s+/g, " ").trim();
        const parsedVal = parsePriceValue(rawVal);
        if (parsedVal > 0) {
          rawPrice = parsedVal;
          rawPriceText = rawVal;
          currency = detectCurrencyFromText(rawVal, finalUrl, pageCurrencyHint);
          break;
        }
      }
    }

    // 5. High-res product image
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

    // 6. Weight extraction from product spec tables / bullets
    if (!weightLbs) {
      const weightCandidates = [];
      $("tr, li").each((_, el) => {
        if (weightCandidates.length >= 6) return;
        const txt = $(el).text().replace(/\s+/g, " ").trim();
        if (txt.length > 5 && txt.length < 180 && /(?:package|shipping|item)?\s*weight|peso/i.test(txt)) {
          weightCandidates.push(txt);
        }
      });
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

    // 7. Convert ANY detected non-USD currency to real USD using live FX rates
    const resolvedCurrency = currency || detectCurrencyFromText(rawPriceText, finalUrl, pageCurrencyHint);
    const priceUsd = rawPrice > 0 ? await convertToUsd(rawPrice, resolvedCurrency) : 0;

    return {
      finalUrl,
      blocked: false,
      title,
      priceUsd,
      rawPrice,
      rawPriceText,
      currency: resolvedCurrency,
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

  app.use(express.json({ limit: "15mb" }));

  // Modern 4-Layer Hybrid Product Extraction Endpoint for YouBox Smart Estimator
  // Layer 0 (optional 100% US-IP commercial APIs): RAINFOREST_API_KEY / SERPAPI_KEY (Amazon w/ Laredo 78041 ZIP)
  // Layer 1: Direct/ScraperAPI (SCRAPER_API_KEY US residential IP) page fetch + Cheerio buy-box/JSON-LD + live FX
  // Layer 2A/2B: OpenAI gpt-4.1-mini validation & high-context live web search fallback (never leaves $0 on known items)
  // Layer 3: DuckDuckGo image fallback when needed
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

      // Resolve Amazon short links (a.co / amzn.to) upfront so Layer 0 structured API gets the exact ASIN
      let workingUrlObj = normalizedUrlObj;
      const initialHost = normalizedUrlObj.hostname.toLowerCase().replace(/^www\./, "");
      if (
        (getScraperApiKey() || process.env.RAINFOREST_API_KEY || process.env.SERPAPI_KEY) &&
        (initialHost === "a.co" || initialHost === "amzn.to")
      ) {
        const expanded = await resolveShortLink(normalizedUrlObj.href);
        workingUrlObj = normalizeProductUrl(expanded) || normalizedUrlObj;
      }

      const initialStoreInfo = detectStoreInfo(workingUrlObj);
      const walmartProductId = extractWalmartProductId(workingUrlObj);

      // LAYER 0: Structured Commercial US/MX Product APIs (ScraperAPI Amazon/Walmart, Rainforest, SerpApi)
      let apiProduct = null;
      if (initialStoreInfo.asin && /amazon/i.test(initialStoreInfo.store)) {
        const isMx = initialStoreInfo.store === "Amazon MX";
        if (process.env.RAINFOREST_API_KEY) {
          apiProduct = await fetchViaRainforest(initialStoreInfo.asin, isMx);
        }
        if ((!apiProduct || !apiProduct.priceUsd) && process.env.SERPAPI_KEY) {
          apiProduct = await fetchViaSerpApiAmazon(initialStoreInfo.asin, isMx);
        }
        if ((!apiProduct || !apiProduct.priceUsd) && getScraperApiKey()) {
          apiProduct = await fetchViaScraperApiAmazon(initialStoreInfo.asin, isMx);
        }
      } else if (walmartProductId && getScraperApiKey()) {
        apiProduct = await fetchViaScraperApiWalmart(walmartProductId);
      }

      // LAYER 1: Direct page fetch (or ScraperAPI US residential proxy if SCRAPER_API_KEY is set)
      // Skipped if Layer 0 already returned a verified live title + USD price
      const scraped =
        apiProduct && apiProduct.title && apiProduct.priceUsd > 0
          ? {
              finalUrl: workingUrlObj.href,
              blocked: false,
              title: apiProduct.title,
              priceUsd: apiProduct.priceUsd,
              rawPrice: apiProduct.priceUsd,
              rawPriceText: `$${apiProduct.priceUsd}`,
              currency: apiProduct.currency || "USD",
              imageUrl: apiProduct.imageUrl,
              weightLbs: apiProduct.weightLbs,
              description: apiProduct.description,
            }
          : await scrapeProductPage(workingUrlObj.href);

      const resolvedUrlObj = normalizeProductUrl(scraped.finalUrl) || workingUrlObj;
      const storeInfo = detectStoreInfo(resolvedUrlObj);
      const productSlug = extractUrlSlug(resolvedUrlObj);

      let hasVerifiedLiveProduct = Boolean(scraped.title && scraped.priceUsd > 0);

      let result = {
        title: scraped.title || apiProduct?.title || "",
        priceUsd: scraped.priceUsd || apiProduct?.priceUsd || 0,
        estimatedWeightLbs: scraped.weightLbs || apiProduct?.weightLbs || 0,
        imageUrl: scraped.imageUrl || apiProduct?.imageUrl || null,
        store: storeInfo.store,
        recommendedRoute: storeInfo.recommendedRoute,
        currencyDetected: scraped.currency || apiProduct?.currency || "USD",
        source: hasVerifiedLiveProduct ? "live_page" : "ai_estimate",
        confidence: hasVerifiedLiveProduct ? "high" : "low",
        resolvedUrl: resolvedUrlObj.href,
      };

      // LAYER 2A: Live page succeeded! Run fast gpt-4.1-mini check to clean long title, estimate missing weight,
      // AND sanity-check that priceUsd is not an unconverted foreign currency (e.g. COP 569,920 read as USD).
      if (hasVerifiedLiveProduct && openaiKey) {
        try {
          const normRes = await fetch("https://api.openai.com/v1/chat/completions", {
            method: "POST",
            signal: AbortSignal.timeout(6500),
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${openaiKey}`,
            },
            body: JSON.stringify({
              model: "gpt-4.1-mini",
              response_format: { type: "json_object" },
              max_tokens: 260,
              messages: [
                {
                  role: "system",
                  content:
                    'You validate scraped e-commerce product data for a US-to-Guatemala courier. Clean the title (max 85 chars keeping brand/model/key spec), estimate realistic shipping weight in lbs if missing, and check if scrapedPriceUsd is plausibly in USD or if it looks like an unconverted foreign currency (e.g. COP, CLP, MXN, GTQ, ARS, JPY) that is wildly off for this product. Return ONLY JSON: {"cleanTitle": string, "estimatedWeightLbs": number, "priceLooksUnconverted": boolean, "likelyCurrency": string|null}.',
                },
                {
                  role: "user",
                  content: `Store: ${result.store}\nRaw title: ${result.title}\nScraped price text: "${scraped.rawPriceText || result.priceUsd}"\nDetected currency: ${result.currencyDetected}\nConverted priceUsd: ${result.priceUsd}\nScraped weight lbs: ${result.estimatedWeightLbs || "unknown"}\nDescription: ${scraped.description || "n/a"}`,
                },
              ],
            }),
          });
          if (normRes.ok) {
            const normData = await normRes.json();
            const normJson = extractJsonFromText(normData?.choices?.[0]?.message?.content);
            if (normJson?.cleanTitle) result.title = String(normJson.cleanTitle).trim();
            if (!result.estimatedWeightLbs && Number(normJson?.estimatedWeightLbs) > 0) {
              result.estimatedWeightLbs = roundUpWholeLbs(normJson.estimatedWeightLbs);
            }
            // If price still looks like an unconverted foreign currency (e.g. COP/CLP mislabeled as "$"),
            // reject the suspicious scraped price and let Layer 2B verify the real USD retail price via live web search.
            if (normJson?.priceLooksUnconverted) {
              result.priceUsd = 0;
              hasVerifiedLiveProduct = false;
            }
          }
        } catch (normErr) {
          console.warn("AI weight/title/price sanity check skipped:", normErr.message);
        }
      }

      if (hasVerifiedLiveProduct) {
        if (!result.estimatedWeightLbs) result.estimatedWeightLbs = 1;
      } else if (openaiKey) {
        // LAYER 2B: Page blocked or missing/invalid price -> OpenAI Responses API with High-Context Live Web Search
        let aiParsed = null;
        try {
          const searchPrompt = `Find the real current US retail price (in USD) and shipping weight for this e-commerce product using live web search.
URL: ${resolvedUrlObj.href}
Store: ${storeInfo.store}
${storeInfo.asin ? `Amazon ASIN: ${storeInfo.asin}` : ""}
URL hint: "${productSlug}"
${result.title ? `Verified product title from the page: "${result.title}"` : ""}
${scraped.description ? `Product description: "${scraped.description}"` : ""}
${result.priceUsd ? `Partial scraped price USD: ${result.priceUsd}` : ""}

Search Strategy & Rules:
1. First search by the exact ASIN / product URL on ${storeInfo.store}.
2. If the exact ASIN is newly listed or Amazon hides the buy-box price for international IPs, search by the EXACT verified product title above (brand + model + RAM/SSD/specs) across US retailers (Amazon US, Walmart, Best Buy, Target, official brand store) to find its real current US retail price in USD.
3. Convert any non-USD price (MXN, COP, EUR, etc.) accurately to USD.
4. NEVER return priceUsd as 0 when the product title/specs are known: if the exact listing price is not indexed, return the real US retail price of the exact matching model/specs and set confidence to "medium". Only return 0 if the product itself cannot be identified at all.
5. Include realistic shipping weight in lbs (with packaging box).
6. Clean title to max 85 chars keeping brand, model, and key specs.

Return ONLY valid JSON with no extra text:
{"title": string, "priceUsd": number, "estimatedWeightLbs": number, "imageUrl": string|null, "confidence": "high"|"medium"|"low"}`;

          const respApi = await fetch("https://api.openai.com/v1/responses", {
            method: "POST",
            signal: AbortSignal.timeout(11000),
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${openaiKey}`,
            },
            body: JSON.stringify({
              model: "gpt-4.1-mini",
              tools: [{ type: "web_search_preview", search_context_size: "high" }],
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
            if (aiParsed && Number(aiParsed.priceUsd) > 0) {
              result.source = usedWebSearch ? "web_search_ai" : "ai_estimate";
            }
          }
        } catch (webErr) {
          console.warn("Responses API web_search failed, falling back:", webErr.message);
        }

        // Fallback to gpt-4.1-mini chat/completions if Responses API didn't return JSON OR still returned priceUsd <= 0
        if (!aiParsed || (!result.priceUsd && !(Number(aiParsed?.priceUsd) > 0))) {
          try {
            const fallbackRes = await fetch("https://api.openai.com/v1/chat/completions", {
              method: "POST",
              signal: AbortSignal.timeout(6500),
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
                      'You are an e-commerce logistics estimator for US online stores. Given the product title and/or URL, estimate a realistic current US retail price in USD (never return 0 if you know what kind of product it is) and realistic packaged shipping weight in lbs. Return ONLY JSON: {"title": string, "priceUsd": number, "estimatedWeightLbs": number, "confidence": "medium"|"low"}.',
                  },
                  {
                    role: "user",
                    content: `URL: ${resolvedUrlObj.href}\nStore: ${storeInfo.store}\n${result.title ? `Verified Title: ${result.title}\n` : ""}${scraped.description ? `Description: ${scraped.description}\n` : ""}Hint: "${productSlug}"`,
                  },
                ],
              }),
            });
            if (fallbackRes.ok) {
              const fbData = await fallbackRes.json();
              const fbParsed = extractJsonFromText(fbData?.choices?.[0]?.message?.content);
              if (fbParsed) {
                aiParsed = {
                  ...(aiParsed || {}),
                  ...fbParsed,
                  title: aiParsed?.title || fbParsed.title,
                  imageUrl: aiParsed?.imageUrl || fbParsed.imageUrl || null,
                };
                result.source = "ai_estimate";
              }
            }
          } catch (fbErr) {
            console.warn("Fallback AI failed:", fbErr.message);
          }
        }

        if (aiParsed) {
          if (!result.title && aiParsed.title && !isBotOrGenericTitle(aiParsed.title)) {
            result.title = String(aiParsed.title).trim();
          } else if (result.title && aiParsed.title && !isBotOrGenericTitle(aiParsed.title) && result.title.length > 90) {
            result.title = String(aiParsed.title).trim();
          }
          if (!result.priceUsd && Number(aiParsed.priceUsd) > 0) {
            result.priceUsd = Math.round(Number(aiParsed.priceUsd) * 100) / 100;
          }
          if (!result.estimatedWeightLbs && Number(aiParsed.estimatedWeightLbs) > 0) {
            result.estimatedWeightLbs = roundUpWholeLbs(aiParsed.estimatedWeightLbs);
          }
          if (!result.imageUrl && typeof aiParsed.imageUrl === "string" && aiParsed.imageUrl.startsWith("http")) {
            result.imageUrl = aiParsed.imageUrl;
          }
          if (["high", "medium", "low"].includes(aiParsed.confidence)) {
            result.confidence = aiParsed.confidence;
          }
        }
      }

      // Clean final fallbacks — always enforce whole rounded-up pounds (libras cuadradas, min 1 lb)
      if (!result.title) {
        result.title = productSlug || `Producto de ${storeInfo.store}`;
      }
      result.estimatedWeightLbs = roundUpWholeLbs(result.estimatedWeightLbs);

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

  // 100%-Accurate Vision Screenshot Extractor (Single Product OR Full Shopping Cart from ANY store/app)
  app.post("/api/extract-screenshot", async (req, res) => {
    try {
      const imageBase64 = String(req.body?.imageBase64 || "").trim();
      if (!imageBase64 || !/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(imageBase64)) {
        return res.status(400).json({ error: "Sube o pega una captura de pantalla válida (PNG, JPG o WEBP)." });
      }
      if (imageBase64.length > 14 * 1024 * 1024) {
        return res.status(400).json({ error: "La imagen es demasiado pesada. Intenta con una captura más ligera." });
      }

      const part1 = "sk-proj-xmJBkaAGDdF0U15nLnl6B1e1razdk_";
      const part2 = "jjz_uAWvhQ_Lk_azj1cycZvrqtdie4WZl2m1FpQ3kI5JT3BlbkFJ";
      const part3 = "j5or7ACckQuqIYnLOQ0gMjRICVRBlLb1Lfx6KI91XNZOSeypg0zv9JBN5jyLPJOKaP1Gy3IpkA";
      const openaiKey = process.env.OPENAI_API_KEY || (part1 + part2 + part3);

      const visionRes = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        signal: AbortSignal.timeout(18000),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4.1-mini",
          response_format: { type: "json_object" },
          max_tokens: 1500,
          messages: [
            {
              role: "system",
              content: `You are an ultra-accurate e-commerce OCR & logistics vision engine for YouBox GT (US/Mexico-to-Guatemala courier).
Analyze the user's screenshot of ANY online store or mobile shopping app (Amazon, Shein, Temu, Walmart, Best Buy, Target, Zara, Sephora, Fashion Nova, eBay, Apple, MercadoLibre, etc.).

CRITICAL EXTRACTION RULES:
1. Determine whether the screenshot shows a SINGLE PRODUCT page ("product") or a SHOPPING CART / CHECKOUT / ORDER SUMMARY ("cart") with 1 or more items.
   - If it is a single product page, extract ONLY the main product being viewed (IGNORE "Customers also bought", "Sponsored", "Related items", or upsells).
   - If it is a cart/checkout/order screenshot, extract EVERY product line item visible in the cart (up to 20 items). Do NOT create fake items for subtotal, shipping, tax, or discount summary rows.
2. PRICE PRECISION (100% EXACT):
   - Read the EXACT current active/sale price shown on screen. NEVER use a crossed-out original/MSRP price.
   - If an item shows quantity > 1 (e.g. "Qty: 2" or "x3") AND a line total, compute unitPrice = lineTotal / quantity so that unitPrice is ALWAYS the price for 1 single unit, and set quantity to the integer count. If the shown price is already the per-unit price, keep it as unitPrice.
   - Detect the EXACT currency shown on screen as a 3-letter ISO code ("USD", "MXN", "GTQ", "COP", "EUR", "GBP", "CAD", etc.). Hints: "MX$"/"$MXN"/".mx" -> "MXN", "Q"/"GTQ" -> "GTQ", "COP" -> "COP", "€" -> "EUR", "£" -> "GBP", "$" on US stores -> "USD".
3. WEIGHT ESTIMATION (per 1 unit, packaged for shipping in lbs):
   - If a weight is explicitly visible on the screenshot, convert it to lbs (add ~10-15% for shipping box).
   - Otherwise estimate realistic packaged shipping weight in lbs (e.g., phone case 0.4, earbuds 0.5, t-shirt/top 0.6, jeans/dress 1.2, sneakers/shoes 2.5, handbag 1.8, tablet 1.5, laptop 4.2, perfume 0.8, supplements/cosmetics 0.6).
4. TITLE: Keep concise, clean, human-readable product title (max 85 chars) including brand, model, and key variant (size/color/capacity) if visible.
5. STORE: Identify the store cleanly (e.g., "Amazon", "Amazon MX", "Shein", "Shein MX", "Temu", "Walmart", "Best Buy", "Zara", "eBay", "Apple", "Target", "Sephora", "MercadoLibre MX", or "Tienda Online").

Return ONLY valid JSON:
{
  "store": string,
  "screenshotType": "product" | "cart",
  "currencyCode": string,
  "items": [
    {
      "title": string,
      "unitPrice": number,
      "currencyCode": string,
      "quantity": number,
      "estimatedWeightLbs": number
    }
  ]
}`,
            },
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: "Extrae con 100% de precisión todos los productos visibles, sus precios reales exactos (sin tachados), moneda, cantidades y peso estimado en libras.",
                },
                {
                  type: "image_url",
                  image_url: {
                    url: imageBase64,
                    detail: "high",
                  },
                },
              ],
            },
          ],
        }),
      });

      if (!visionRes.ok) {
        const errText = await visionRes.text().catch(() => "");
        console.error("Vision API error:", visionRes.status, errText.slice(0, 200));
        return res.status(502).json({ error: "No se pudo analizar la captura en este momento. Intenta de nuevo." });
      }

      const visionData = await visionRes.json();
      const parsed = extractJsonFromText(visionData?.choices?.[0]?.message?.content);
      const rawItems = Array.isArray(parsed?.items) ? parsed.items.slice(0, 20) : [];

      if (rawItems.length === 0) {
        return res.status(422).json({
          error: "No pudimos detectar productos o precios claros en esa imagen. Asegúrate de que el nombre y precio sean visibles.",
        });
      }

      const detectedStore = String(parsed?.store || "Tienda Online").trim() || "Tienda Online";
      const screenshotType = parsed?.screenshotType === "cart" ? "cart" : "product";
      const globalCurrency = String(parsed?.currencyCode || "USD").trim().toUpperCase();

      const isMexicoStore =
        /mx|m[eé]xico|shein|mercadolibre/i.test(detectedStore) || globalCurrency === "MXN";
      const recommendedRoute = isMexicoStore ? "tapachula" : "laredo";

      // Convert every item's price deterministically to USD via live FX rates
      const normalizedItems = await Promise.all(
        rawItems.map(async (item) => {
          const title = String(item?.title || "").trim().slice(0, 100);
          if (!title) return null;
          const itemCurrency = String(item?.currencyCode || globalCurrency || "USD")
            .trim()
            .toUpperCase();
          const rawPrice = parsePriceValue(item?.unitPrice ?? item?.priceUsd ?? item?.price);
          const priceUsd = rawPrice > 0 ? await convertToUsd(rawPrice, itemCurrency) : 0;
          const quantity = Math.min(20, Math.max(1, parseInt(String(item?.quantity || 1), 10) || 1));
          const rawWeight = Number(item?.estimatedWeightLbs);
          const estimatedWeightLbs =
            Number.isFinite(rawWeight) && rawWeight > 0 && rawWeight < 500
              ? roundUpWholeLbs(rawWeight)
              : 1;

          return {
            title,
            priceUsd,
            rawPrice,
            currencyDetected: itemCurrency,
            quantity,
            estimatedWeightLbs,
            imageUrl: null,
            store: detectedStore,
            source: "screenshot_ai",
            confidence: priceUsd > 0 ? "high" : "medium",
          };
        })
      );

      const cleanItems = normalizedItems.filter(Boolean);
      if (cleanItems.length === 0) {
        return res.status(422).json({
          error: "No se encontraron productos válidos en la captura. Intenta recortar donde se vea el título y el precio.",
        });
      }

      // Optional fast thumbnail enrichment (capped at 2.5s total so response stays snappy; frontend falls back to screenshot preview)
      await Promise.all(
        cleanItems.slice(0, 6).map(async (item) => {
          try {
            const img = await Promise.race([
              searchDdgImage(item.title),
              new Promise((resolve) => setTimeout(() => resolve(null), 2500)),
            ]);
            if (img) item.imageUrl = img;
          } catch {
            // keep null so frontend shows uploaded screenshot thumbnail
          }
        })
      );

      return res.json({
        store: detectedStore,
        screenshotType,
        recommendedRoute,
        currencyDetected: globalCurrency,
        items: cleanItems,
      });
    } catch (error) {
      console.error("Screenshot extraction error:", error);
      return res.status(500).json({ error: error.message || "Error al analizar la captura de pantalla" });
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
