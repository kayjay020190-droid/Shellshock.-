import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { GoogleGenAI } from "@google/genai";

const PORT = 3000;

function getImageBetaClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: {
      timeout: 300_000,
      headers: { "User-Agent": "aistudio-build" },
    },
  });
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 60_000,
      headers: { "User-Agent": "aistudio-build" },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "4mb" }));

  // Serve MediaPipe Tasks Vision WASM binaries locally so face tracking has zero external WASM dependency
  const wasmDir = path.resolve(process.cwd(), "node_modules/@mediapipe/tasks-vision/wasm");
  if (fs.existsSync(wasmDir)) {
    app.use("/mediapipe-wasm", express.static(wasmDir));
  }

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      hasGeminiKey: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY"
      ),
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
    });
  });

  // Billing configuration status (never exposes secret values)
  app.get("/api/billing/status", (_req, res) => {
    const hasSecret = Boolean(process.env.STRIPE_SECRET_KEY);
    res.json({
      configured: hasSecret,
      plans: {
        pro: Boolean(hasSecret && process.env.STRIPE_PRO_PRICE_ID),
        studio: Boolean(hasSecret && process.env.STRIPE_STUDIO_PRICE_ID),
        credits: Boolean(hasSecret && process.env.STRIPE_CREDITS_PRICE_ID),
      },
    });
  });

  // Create Stripe Checkout Session via official REST API (requires STRIPE_SECRET_KEY & price IDs)
  app.post("/api/billing/create-checkout-session", async (req, res) => {
    const stripeKey = process.env.STRIPE_SECRET_KEY;
    const plan = typeof req.body?.plan === "string" ? req.body.plan : "";
    const userEmail = typeof req.body?.email === "string" ? req.body.email.trim().slice(0, 254) : "";

    const priceMap: Record<string, { priceId: string | undefined; mode: "subscription" | "payment" }> = {
      pro: { priceId: process.env.STRIPE_PRO_PRICE_ID, mode: "subscription" },
      studio: { priceId: process.env.STRIPE_STUDIO_PRICE_ID, mode: "subscription" },
      credits: { priceId: process.env.STRIPE_CREDITS_PRICE_ID, mode: "payment" },
    };

    const selected = priceMap[plan];
    if (!selected) {
      return res.status(400).json({ error: "Invalid plan selected." });
    }

    if (!stripeKey || !selected.priceId) {
      return res.status(503).json({
        configured: false,
        error:
          "Stripe billing keys are not configured yet. Add STRIPE_SECRET_KEY and the corresponding price ID in Settings > Secrets to enable live checkout.",
      });
    }

    const rawAppUrl = process.env.APP_URL;
    let baseUrl = "http://localhost:3000";
    if (rawAppUrl && rawAppUrl !== "MY_APP_URL") {
      try {
        const parsed = new URL(rawAppUrl);
        if (parsed.protocol === "https:" || parsed.protocol === "http:") {
          baseUrl = parsed.origin;
        }
      } catch {
        baseUrl = "http://localhost:3000";
      }
    }

    const params = new URLSearchParams();
    params.set("mode", selected.mode);
    params.set("line_items[0][price]", selected.priceId);
    params.set("line_items[0][quantity]", "1");
    params.set("success_url", `${baseUrl}/?billing=success&plan=${encodeURIComponent(plan)}`);
    params.set("cancel_url", `${baseUrl}/?view=pricing&billing=cancelled`);
    if (userEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userEmail)) {
      params.set("customer_email", userEmail);
    }

    try {
      const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${stripeKey}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
      });
      const data = (await response.json()) as { url?: string; error?: { message?: string } };
      if (!response.ok || !data.url) {
        return res.status(502).json({
          error: data.error?.message || "Stripe did not return a checkout URL.",
        });
      }
      return res.json({ url: data.url });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return res.status(500).json({ error: `Could not reach Stripe Checkout: ${msg}` });
    }
  });

  // Nano Banana 3 Layered SVG Generation (v1beta svg_layering)
  app.post("/api/svg-layers", async (req, res) => {
    const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
    if (!prompt) {
      return res.status(400).json({ error: "Please enter a prompt describing the avatar or prop." });
    }

    const imageBetaAi = getImageBetaClient();
    if (!imageBetaAi) {
      return res.status(400).json({
        error:
          "No paid Gemini API key is configured. Add a paid key in Settings > Secrets to generate new layered SVGs with Nano Banana 3, or customize the built-in rigs right now.",
      });
    }

    try {
      const enrichedPrompt = [
        `Create a clean, bold, streamer-mascot vector illustration with distinct grouped <g> layers suitable for an avatar rig: ${prompt}.`,
        "Use crisp shapes, clear named <g> groups (background/shadow, body, details, accessories, badge text), and leave clear space in the upper-center face area for live webcam eye and mouth cutouts.",
      ].join(" ");

      const interaction = await imageBetaAi.interactions.create({
        model: "gemini-nano-banana-3",
        input: enrichedPrompt,
        response_format: {
          type: "image",
        },
        generation_config: {
          image_config: { task: "svg_layering" },
          thinking_level: "medium",
        },
        store: false,
      });

      let svgContent = "";
      let previewDataUrl: string | null = null;

      for (const step of interaction.steps ?? []) {
        if (step.type === "model_output") {
          for (const block of step.content ?? []) {
            if (block.type === "image" && block.data) {
              const mime = block.mime_type || "";
              if (mime.includes("svg")) {
                svgContent = Buffer.from(block.data, "base64").toString("utf-8");
              } else if (mime.startsWith("image/") && !previewDataUrl) {
                previewDataUrl = `data:${mime};base64,${block.data}`;
              }
            }
          }
        }
      }

      // Fallback check on convenience output_image if steps didn't surface it
      if (!svgContent && interaction.output_image?.data) {
        const mime = interaction.output_image.mime_type || "";
        if (mime.includes("svg")) {
          svgContent = Buffer.from(interaction.output_image.data, "base64").toString("utf-8");
        }
      }

      if (!svgContent) {
        return res.status(502).json({
          error: "Nano Banana 3 did not return an SVG layer document. Please try rephrasing your prompt.",
        });
      }

      return res.json({
        svg: svgContent,
        previewDataUrl,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      if (/PERMISSION_DENIED|API_KEY_INVALID|403/i.test(message)) {
        return res.status(403).json({
          error:
            "Gemini API rejected the key. Please verify a billing-enabled key is set in Settings > Secrets.",
        });
      }
      if (/RESOURCE_EXHAUSTED|429/i.test(message)) {
        return res.status(429).json({
          error:
            "Quota exceeded for Nano Banana 3. A paid-tier Gemini API key in Settings > Secrets is required for layered SVG generation.",
        });
      }
      return res.status(500).json({
        error: `Layered SVG generation failed: ${message}`,
      });
    }
  });

  // AI 3D Procedural Avatar Blueprint Designer (Gemini 4 Hydrogen -> Three.js Rig)
  app.post("/api/ai-3d-avatar", async (req, res) => {
    const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
    const uploadedModel = req.body?.uploadedModel as { name?: string; format?: string; textSnippet?: string } | undefined;
    if (!prompt && !uploadedModel) {
      return res.status(400).json({ error: "Please describe the 3D model or upload a .glb / .obj wedge file." });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(400).json({
        error:
          "No Gemini API key is configured in Settings > Secrets. Add a Gemini API key to generate custom AI WebGL models.",
      });
    }

    try {
      const modelContext = uploadedModel
        ? `Based on uploaded 3D model "${uploadedModel.name || 'model'}" (format: .${uploadedModel.format || 'glb'}) ${uploadedModel.textSnippet ? `with vertex data summary: ${uploadedModel.textSnippet.slice(0, 300)}...` : ''}.`
        : "";

      const schema = {
        type: "object",
        properties: {
          name: { type: "string", description: "Short 1-3 word character name" },
          subtitle: { type: "string", description: "Short 2-5 word style summary" },
          headShape: {
            type: "string",
            enum: ["peanut", "canine", "feline", "warrior", "alien", "tactical", "racer"],
          },
          textureStyle: {
            type: "string",
            enum: ["fur", "skin", "bio-armor", "carbon", "tactical", "metallic", "roasted"],
          },
          primaryColor: { type: "string", description: "Hex color #rrggbb for main head" },
          secondaryColor: { type: "string", description: "Hex color #rrggbb for cheeks/jaw/gradient" },
          accentColor: { type: "string", description: "Hex color #rrggbb for markings/glows/stripes" },
          crownColor: { type: "string", description: "Hex color #rrggbb for hair/helmet/horns/crown" },
          armorColor: { type: "string", description: "Hex color #rrggbb for shoulder/collar gear" },
          earStyle: {
            type: "string",
            enum: ["none", "dog-perked", "dog-floppy", "cat", "human", "horns", "comms"],
          },
          crownStyle: {
            type: "string",
            enum: ["none", "saiyan-spikes", "bio-gem", "fast-helmet", "f1-aero", "mohawk", "crown"],
          },
          faceGear: {
            type: "string",
            enum: ["none", "dog-snout", "cat-snout", "scouter", "skull-mask", "nvg-up", "visor-up"],
          },
          shoulderStyle: {
            type: "string",
            enum: [
              "none",
              "fur-collar",
              "bell-collar",
              "saiyan-armor",
              "bio-armor",
              "plate-carrier",
              "racing-hans",
            ],
          },
          metalness: { type: "number", description: "0.0 to 0.9" },
          roughness: { type: "number", description: "0.15 to 0.95" },
          faceTintHex: { type: "string", description: "Hex color #rrggbb for webcam cutout blending" },
        },
        required: [
          "name",
          "subtitle",
          "headShape",
          "textureStyle",
          "primaryColor",
          "secondaryColor",
          "accentColor",
          "crownColor",
          "armorColor",
          "earStyle",
          "crownStyle",
          "faceGear",
          "shoulderStyle",
          "metalness",
          "roughness",
          "faceTintHex",
        ],
      };

      const candidateModels = ["gemini-helium", "gemini-3.5-flash-lite", "gemini-4-hydrogen"];
      let raw = "";
      let lastError: unknown = null;

      for (const model of candidateModels) {
        try {
          const interaction = await ai.interactions.create({
            model,
            system_instruction:
              "You are a senior AAA 3D character artist designing photorealistic PBR materials, cohesive studio color palettes, and sculpted silhouettes for live-tracked streaming avatar busts. Favor grounded, lifelike, mature tones (natural skin tones, weathered fur gradations, gunmetal, anodized alloys, carbon weave, tactical olives, obsidian, brushed bronze/gold) rather than flat cartoon neon colors unless the user explicitly asks for neon. Match metalness and roughness physically (skin ~0.0 metalness / 0.55-0.68 roughness; fur ~0.0 / 0.78-0.9; matte tactical fabric ~0.05 / 0.8-0.92; painted armor/carbon ~0.35-0.6 / 0.25-0.42; brushed metal ~0.75-0.9 / 0.2-0.38). Keep faceTintHex matched to the front face skin/fur/armor tone so live webcam eyes and mouth blend seamlessly.",
            input: `${modelContext} User prompt/instructions: ${prompt || "Enhance and style this 3D WebGL model with premium streamer PBR materials and lighting."}`,
            store: false,
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema,
            },
          });
          raw = interaction.output_text?.trim() || "";
          if (raw) {
            break;
          }
          lastError = new Error(`${model} returned an empty response.`);
        } catch (modelErr: unknown) {
          lastError = modelErr;
          const msg = modelErr instanceof Error ? modelErr.message : String(modelErr);
          const isTransient = /503|429|UNAVAILABLE|high demand|overloaded|DEADLINE_EXCEEDED|timeout|ECONNRESET|fetch failed/i.test(msg);
          if (!isTransient) {
            throw modelErr;
          }
        }
      }

      if (!raw) {
        if (lastError) {
          throw lastError;
        }
        return res.status(502).json({ error: "AI 3D designer returned an empty response." });
      }
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const toHex = (value: unknown, fallback: string): string => {
        if (typeof value !== "string") return fallback;
        const cleaned = value.trim().replace(/^#/, "");
        if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
          return `#${cleaned.toLowerCase()}`;
        }
        return fallback;
      };
      return res.json({
        spec: {
          ...parsed,
          primaryColor: toHex(parsed.primaryColor, "#475569"),
          secondaryColor: toHex(parsed.secondaryColor, "#94a3b8"),
          accentColor: toHex(parsed.accentColor, "#f59e0b"),
          crownColor: toHex(parsed.crownColor, "#1e293b"),
          armorColor: toHex(parsed.armorColor, "#334155"),
          faceTintHex: toHex(parsed.faceTintHex, toHex(parsed.primaryColor, "#e2e8f0")),
          id: `ai-3d-${Date.now()}`,
        },
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      if (/PERMISSION_DENIED|API_KEY_INVALID|403/i.test(message)) {
        return res.status(403).json({
          error: "Gemini API rejected the key. Please verify your API key in Settings > Secrets.",
        });
      }
      if (/503|429|UNAVAILABLE|high demand|overloaded|DEADLINE_EXCEEDED|timeout/i.test(message)) {
        return res.status(503).json({
          error: "AI 3D model generator is temporarily busy due to high demand. Please try again in a moment.",
        });
      }
      return res.status(500).json({
        error: `AI 3D avatar design failed: ${message}`,
      });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      plugins: [
        {
          name: "disable-hmr-ws-in-middleware",
          apply: "serve",
          enforce: "post",
          transform(code, id) {
            const cleanId = id.split("?")[0];
            if (cleanId.endsWith("/vite/dist/client/client.mjs")) {
              return code
                .replace(
                  'else throw new SendBeforeConnectError("send was called before connect");',
                  "else return;"
                )
                .replace(
                  'else throw new SendBeforeConnectError("invoke was called before connect");',
                  "else return;"
                )
                .replace(
                  "wsTransport.send(data);",
                  "/* HMR WS send disabled in Express middleware mode */"
                )
                .replace(
                  "transport.connect(createHMRHandler(handleMessage));",
                  "/* HMR WebSocket disabled in Express middleware mode */"
                )
                .replace(
                  "setupForwardConsoleHandler(transport, forwardConsole);",
                  "/* Console WS forwarding disabled in Express middleware mode */"
                );
            }
            return null;
          },
        },
      ],
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`ShellCast Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
