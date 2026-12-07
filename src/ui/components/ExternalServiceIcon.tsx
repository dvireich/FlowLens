import type { ExternalServiceKind } from "../types";
import { useT, type TranslationKey } from "../i18n";

export interface ServiceVisualPalette {
  accent: string;
  bg: string;
  border: string;
  shortLabel: string;
}

export const EXTERNAL_SERVICE_PALETTE: Record<
  ExternalServiceKind,
  ServiceVisualPalette
> = {
  "azure-eventhub": {
    accent: "#06b6d4",
    bg: "rgba(6, 182, 212, 0.14)",
    border: "rgba(6, 182, 212, 0.42)",
    shortLabel: "Event Hubs"
  },
  "service-bus": {
    accent: "#f59e0b",
    bg: "rgba(245, 158, 11, 0.14)",
    border: "rgba(245, 158, 11, 0.42)",
    shortLabel: "Service Bus"
  },
  "blob-storage": {
    accent: "#38bdf8",
    bg: "rgba(56, 189, 248, 0.14)",
    border: "rgba(56, 189, 248, 0.42)",
    shortLabel: "Blob Storage"
  },
  "sql-database": {
    accent: "#60a5fa",
    bg: "rgba(96, 165, 250, 0.14)",
    border: "rgba(96, 165, 250, 0.42)",
    shortLabel: "SQL Database"
  },
  kusto: {
    accent: "#2dd4bf",
    bg: "rgba(45, 212, 191, 0.14)",
    border: "rgba(45, 212, 191, 0.42)",
    shortLabel: "Kusto (ADX)"
  },
  "cosmos-nosql": {
    accent: "#a78bfa",
    bg: "rgba(167, 139, 250, 0.15)",
    border: "rgba(167, 139, 250, 0.42)",
    shortLabel: "Cosmos DB"
  },
  "redis-cache": {
    accent: "#fb7185",
    bg: "rgba(251, 113, 133, 0.14)",
    border: "rgba(251, 113, 133, 0.42)",
    shortLabel: "Redis Cache"
  },
  "key-vault": {
    accent: "#fbbf24",
    bg: "rgba(251, 191, 36, 0.14)",
    border: "rgba(251, 191, 36, 0.42)",
    shortLabel: "Key Vault"
  },
  "ai-provider": {
    accent: "#c084fc",
    bg: "rgba(192, 132, 252, 0.15)",
    border: "rgba(192, 132, 252, 0.45)",
    shortLabel: "AI Runtime"
  },
  github: {
    accent: "#a5b4fc",
    bg: "rgba(165, 180, 252, 0.14)",
    border: "rgba(165, 180, 252, 0.4)",
    shortLabel: "GitHub"
  },
  "azure-devops": {
    accent: "#0078d4",
    bg: "rgba(56, 189, 248, 0.14)",
    border: "rgba(56, 189, 248, 0.42)",
    shortLabel: "Azure DevOps"
  },
  "git-vcs": {
    accent: "#fb923c",
    bg: "rgba(251, 146, 60, 0.14)",
    border: "rgba(251, 146, 60, 0.4)",
    shortLabel: "Git VCS"
  },
  filesystem: {
    accent: "#34d399",
    bg: "rgba(52, 211, 153, 0.13)",
    border: "rgba(52, 211, 153, 0.38)",
    shortLabel: "Disk Storage"
  },
  "http-api": {
    accent: "#818cf8",
    bg: "rgba(129, 140, 248, 0.14)",
    border: "rgba(129, 140, 248, 0.4)",
    shortLabel: "HTTP API"
  }
};

/** Kinds whose short label is a description rather than a product name. */
const TRANSLATED_SERVICE_LABELS: Partial<Record<ExternalServiceKind, TranslationKey>> = {
  "ai-provider": "settings.externalService.labels.aiProvider",
  filesystem: "settings.externalService.labels.filesystem"
};

export function renderServiceGlyph(kind: ExternalServiceKind, size = 16) {
  const palette =
    EXTERNAL_SERVICE_PALETTE[kind] ?? EXTERNAL_SERVICE_PALETTE["http-api"];
  const c = palette.accent;

  switch (kind) {
    case "azure-eventhub":
      // Azure Event Hubs streaming brackets & throughput bars
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 6V4h16v2M4 18v2h16v-2" stroke={c} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="6" y="8.5" width="7" height="2.4" rx="1.2" fill={c} />
          <rect x="9" y="13" width="9" height="2.4" rx="1.2" fill={c} opacity="0.85" />
          <circle cx="16.5" cy="9.7" r="1.4" fill={c} />
        </svg>
      );

    case "service-bus":
      // Message bus envelopes / queue lanes
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="5" width="18" height="5.5" rx="1.5" stroke={c} strokeWidth="1.9" />
          <rect x="3" y="13.5" width="18" height="5.5" rx="1.5" stroke={c} strokeWidth="1.9" />
          <path d="M7 7.8h6M7 16.2h10" stroke={c} strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );

    case "blob-storage":
      // Azure Storage container frame + data blocks
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="2.5" stroke={c} strokeWidth="1.9" />
          <path d="M3 8.5h18" stroke={c} strokeWidth="1.7" />
          <rect x="6" y="11" width="5" height="3" rx="0.7" fill={c} />
          <rect x="13" y="11" width="5" height="3" rx="0.7" fill={c} opacity="0.75" />
          <rect x="6" y="15.3" width="12" height="2.4" rx="0.7" fill={c} opacity="0.55" />
        </svg>
      );

    case "sql-database":
      // Classic stacked SQL Database cylinder
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <ellipse cx="12" cy="5.5" rx="7.5" ry="3" stroke={c} strokeWidth="1.9" />
          <path d="M4.5 5.5v13c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3v-13" stroke={c} strokeWidth="1.9" />
          <path d="M4.5 12c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3" stroke={c} strokeWidth="1.8" />
        </svg>
      );

    case "kusto":
      // Kusto / Data Explorer diagonal analytics bars
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="4" y="13" width="3.6" height="7" rx="1" fill={c} opacity="0.7" />
          <rect x="10.2" y="8.5" width="3.6" height="11.5" rx="1" fill={c} opacity="0.88" />
          <rect x="16.4" y="4" width="3.6" height="16" rx="1" fill={c} />
          <circle cx="5.8" cy="8" r="1.8" fill={c} />
        </svg>
      );

    case "cosmos-nosql":
      // Cosmos DB planet + orbital ring
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="5.2" stroke={c} strokeWidth="1.9" />
          <ellipse cx="12" cy="12" rx="10" ry="3.8" transform="rotate(-24 12 12)" stroke={c} strokeWidth="1.7" />
          <circle cx="18.5" cy="7.5" r="1.5" fill={c} />
        </svg>
      );

    case "redis-cache":
      // Cache lightning / fast in-memory diamond
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M13 3L5.5 13.2h5.6L10.2 21l8.3-10.6h-5.7L13 3z" stroke={c} strokeWidth="1.9" strokeLinejoin="round" fill={c} fillOpacity="0.2" />
        </svg>
      );

    case "key-vault":
      // Key Vault shield + keyhole
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 3l7.5 3.2v5.4c0 4.8-3.2 8.4-7.5 9.9-4.3-1.5-7.5-5.1-7.5-9.9V6.2L12 3z" stroke={c} strokeWidth="1.9" />
          <circle cx="12" cy="10.5" r="1.8" fill={c} />
          <path d="M12 12.3v3.7" stroke={c} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case "ai-provider":
      // AI neural 4-point sparkle
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 3l2.2 6.2L20.5 11.5l-6.3 2.3L12 20l-2.2-6.2L3.5 11.5l6.3-2.3L12 3z" stroke={c} strokeWidth="1.8" fill={c} fillOpacity="0.22" strokeLinejoin="round" />
          <circle cx="18.5" cy="5.5" r="1.3" fill={c} />
        </svg>
      );

    case "github":
      // GitHub mark silhouette
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M12 2.5a9.5 9.5 0 00-3 18.52c.47.08.65-.2.65-.45v-1.7c-2.64.57-3.2-1.12-3.2-1.12-.43-1.1-1.05-1.39-1.05-1.39-.86-.59.06-.58.06-.58.95.07 1.46.98 1.46.98.84 1.45 2.22 1.03 2.77.79.08-.62.33-1.03.6-1.27-2.11-.24-4.33-1.05-4.33-4.69 0-1.04.37-1.88.98-2.55-.1-.24-.43-1.21.09-2.52 0 0 .8-.26 2.62.97a9.1 9.1 0 014.76 0c1.82-1.23 2.62-.97 2.62-.97.52 1.31.19 2.28.1 2.52.61.67.97 1.51.97 2.55 0 3.65-2.22 4.45-4.34 4.68.34.3.65.88.65 1.78v2.64c0 .25.17.54.65.45A9.5 9.5 0 0012 2.5z"
            fill={c}
          />
        </svg>
      );

    case "azure-devops":
      // Azure DevOps geometric ribbon
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M17.5 3.5L7.5 6.8 4 10.5v6.2l3.2 1.3V9.6l10.3-2.9v10.4l-6.8 1.4v2L20 18.2V5.4l-2.5-1.9z" fill={c} />
        </svg>
      );

    case "git-vcs":
      // Git branch & commit nodes
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="7" cy="6" r="2.3" stroke={c} strokeWidth="1.9" />
          <circle cx="7" cy="18" r="2.3" stroke={c} strokeWidth="1.9" />
          <circle cx="17" cy="9" r="2.3" stroke={c} strokeWidth="1.9" />
          <path d="M7 8.3v7.4M17 11.3c0 3.2-3 4.2-10 4.2" stroke={c} strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );

    case "filesystem":
      // Local disk storage / folder drive
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M3.5 6.5A2 2 0 015.5 4.5h4.2l2 2.2h6.8a2 2 0 012 2v8.8a2 2 0 01-2 2H5.5a2 2 0 01-2-2V6.5z" stroke={c} strokeWidth="1.9" />
          <path d="M7.5 14.5h9" stroke={c} strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    default:
      // HTTP / REST API Globe
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" stroke={c} strokeWidth="1.9" />
          <ellipse cx="12" cy="12" rx="4" ry="8.5" stroke={c} strokeWidth="1.7" />
          <path d="M4 12h16" stroke={c} strokeWidth="1.7" />
        </svg>
      );
  }
}

export function ExternalServiceEmblem({
  kind,
  size = 36
}: {
  kind: ExternalServiceKind;
  size?: number;
}) {
  const palette =
    EXTERNAL_SERVICE_PALETTE[kind] ?? EXTERNAL_SERVICE_PALETTE["http-api"];
  return (
    <div
      className="fl-ext-emblem-tile"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        background: palette.bg,
        borderColor: palette.border
      }}
    >
      {renderServiceGlyph(kind, Math.round(size * 0.56))}
    </div>
  );
}

export function ExternalServiceBadge({
  kind,
  label
}: {
  kind: ExternalServiceKind;
  label?: string;
}) {
  const t = useT();
  const palette =
    EXTERNAL_SERVICE_PALETTE[kind] ?? EXTERNAL_SERVICE_PALETTE["http-api"];
  const labelKey = TRANSLATED_SERVICE_LABELS[kind];
  const display = label || (labelKey ? t(labelKey) : palette.shortLabel);
  return (
    <span
      className="fl-ext-service-badge"
      style={{
        background: palette.bg,
        borderColor: palette.border,
        color: palette.accent
      }}
      title={t("settings.externalService.dependencyTitle", { service: display })}
    >
      {renderServiceGlyph(kind, 12)}
      <span>{display}</span>
    </span>
  );
}
