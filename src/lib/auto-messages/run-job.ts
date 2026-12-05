import { prisma } from "@/lib/prisma";
import { sendAutoMessageForRule } from "./send";
import { getConversationMessageState } from "./conversation-state";
import { syncAllOpenConversationMessageTimes } from "./sync-message-times";

const WHATSAPP_WINDOW_MS = 24 * 60 * 60 * 1000;

export type AutoMessageSkipDetail = {
  conversationId: number;
  reason: string;
};

export type AutoMessageJobResult = {
  enabled: boolean;
  backfilled: number;
  scanned: number;
  sent: number;
  skipped: number;
  errors: Array<{ conversationId: number; ruleId: number; reason: string }>;
  details: AutoMessageSkipDetail[];
};

export async function runAutoMessagesJob(): Promise<AutoMessageJobResult> {
  const result: AutoMessageJobResult = {
    enabled: false,
    backfilled: 0,
    scanned: 0,
    sent: 0,
    skipped: 0,
    errors: [],
    details: [],
  };

  const settings = await prisma.autoMessageSettings.findUnique({ where: { id: 1 } });
  if (!settings?.enabled) {
    return result;
  }
  result.enabled = true;

  const rules = await prisma.autoMessageRule.findMany({
    where: { activo: true },
    orderBy: { orden: "asc" },
    include: { bot: true },
  });
  if (rules.length === 0) return result;

  result.backfilled = await syncAllOpenConversationMessageTimes();

  const now = Date.now();
  const windowStart = new Date(now - WHATSAPP_WINDOW_MS);

  const conversations = await prisma.conversation.findMany({
    where: {
      status: "open",
      ...(settings.requireAgentOn ? { bot: { activo: true } } : {}),
    },
    include: {
      persona: true,
      channel: true,
      bot: true,
      autoMessageDeliveries: { select: { ruleId: true } },
    },
  });

  const groupMembersByPersona = await buildGroupMembershipMap(
    conversations.map((c) => c.personaId)
  );

  for (const conv of conversations) {
    result.scanned += 1;

    if (settings.pauseOnHandoff && conv.handedOff) {
      result.skipped += 1;
      result.details.push({ conversationId: conv.id, reason: "handed_off" });
      continue;
    }

    const msgState = await getConversationMessageState(conv.id);

    if (!msgState.lastInboundAt || msgState.lastInboundAt < windowStart) {
      result.skipped += 1;
      result.details.push({ conversationId: conv.id, reason: "inbound_outside_24h" });
      continue;
    }

    if (!msgState.lastOutboundAt) {
      result.skipped += 1;
      result.details.push({ conversationId: conv.id, reason: "no_outbound" });
      continue;
    }

    if (!msgState.waitingForLeadReply) {
      result.skipped += 1;
      result.details.push({ conversationId: conv.id, reason: "lead_replied_or_pending" });
      continue;
    }

    const deliveredRuleIds = new Set(conv.autoMessageDeliveries.map((d) => d.ruleId));
    const personaGroupIds = groupMembersByPersona.get(conv.personaId) ?? new Set();

    let sentThisConv = false;
    let skipReason: string | null = null;

    for (const rule of rules) {
      if (sentThisConv) break;
      if (deliveredRuleIds.has(rule.id)) {
        skipReason = "rule_already_sent";
        continue;
      }
      if (!ruleMatchesConversation(rule, conv, personaGroupIds)) {
        skipReason = "rule_scope_mismatch";
        continue;
      }

      const delayMs = rule.delayMinutes * 60 * 1000;
      if (now - msgState.lastOutboundAt.getTime() < delayMs) {
        skipReason = "delay_not_elapsed";
        continue;
      }

      try {
        const sendResult = await sendAutoMessageForRule({ conversation: conv, rule });
        if (sendResult.ok) {
          result.sent += 1;
          sentThisConv = true;
        } else {
          skipReason = sendResult.reason;
          if (sendResult.reason !== "outside_24h_window") {
            result.errors.push({
              conversationId: conv.id,
              ruleId: rule.id,
              reason: sendResult.reason,
            });
          }
        }
      } catch (e) {
        skipReason = e instanceof Error ? e.message : "unknown_error";
        result.errors.push({
          conversationId: conv.id,
          ruleId: rule.id,
          reason: skipReason,
        });
      }
    }

    if (!sentThisConv) {
      result.skipped += 1;
      result.details.push({
        conversationId: conv.id,
        reason: skipReason ?? "no_matching_rule",
      });
    }
  }

  return result;
}

async function buildGroupMembershipMap(
  personaIds: number[]
): Promise<Map<number, Set<number>>> {
  const uniqueIds = [...new Set(personaIds)];
  if (uniqueIds.length === 0) return new Map();

  const members = await prisma.leadGroupMember.findMany({
    where: { personaId: { in: uniqueIds } },
    select: { personaId: true, leadGroupId: true },
  });

  const map = new Map<number, Set<number>>();
  for (const m of members) {
    let set = map.get(m.personaId);
    if (!set) {
      set = new Set();
      map.set(m.personaId, set);
    }
    set.add(m.leadGroupId);
  }
  return map;
}

function ruleMatchesConversation(
  rule: { scope: string; leadGroupId: number | null; channelId: number | null },
  conv: { channelId: number },
  personaGroupIds: Set<number>
): boolean {
  if (rule.channelId != null && rule.channelId !== conv.channelId) {
    return false;
  }
  if (rule.scope === "global") return true;
  if (rule.scope === "group" && rule.leadGroupId != null) {
    return personaGroupIds.has(rule.leadGroupId);
  }
  return false;
}
