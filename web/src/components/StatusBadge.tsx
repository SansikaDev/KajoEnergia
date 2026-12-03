import type { CSSProperties } from "react";
import type { CaseStatus } from "@/lib/types";

const LABELS: Record<CaseStatus, string> = {
  assigned: "Assigned to team",
  needs_triage: "Needs triage",
  outage_redirect: "Outage redirect",
};

const STYLES: Record<CaseStatus, CSSProperties> = {
  assigned: {
    background: "rgba(31, 122, 76, 0.12)",
    color: "#145c38",
    borderColor: "rgba(31, 122, 76, 0.28)",
  },
  needs_triage: {
    background: "rgba(154, 52, 18, 0.12)",
    color: "#9a3412",
    borderColor: "rgba(154, 52, 18, 0.28)",
  },
  outage_redirect: {
    background: "rgba(13, 92, 77, 0.12)",
    color: "#0d5c4d",
    borderColor: "rgba(13, 92, 77, 0.28)",
  },
};

export function StatusBadge({ status }: { status: CaseStatus }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "4px 10px",
        borderRadius: 999,
        border: "1px solid",
        fontSize: 13,
        fontWeight: 600,
        letterSpacing: "0.01em",
        ...STYLES[status],
      }}
    >
      <span
        style={{
          width: 7,
          height: 7,
          borderRadius: "50%",
          background: "currentColor",
        }}
      />
      {LABELS[status]}
    </span>
  );
}
