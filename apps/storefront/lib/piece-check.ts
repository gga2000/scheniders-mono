import { pieceAnswerSchema, type PieceAnswer } from "@scheniders/shared";
import { createSupabaseServiceClient } from "./supabase/server";

/** The longest number a piece carries (public.order_serials). */
export const PIECE_CODE_MAX = 64;

/**
 * What the shop knows about a piece, for the phone that asks: `visitorKey`
 * tells a second look by the same phone from a new one. Nothing is counted
 * here (app/api/piece-check).
 */
export async function readPieceAnswer(tenantId: string, code: string, visitorKey: string): Promise<PieceAnswer> {
  if (code.length > PIECE_CODE_MAX) return { state: "unknown" };
  const { data, error } = await createSupabaseServiceClient().rpc("piece_by_code", { _tenant_id: tenantId, _code: code, _visitor: visitorKey });
  if (error) throw new Error(`Piece check read failed: ${error.message}`);
  return pieceAnswerSchema.parse(data);
}

/** Whether the shop lets buyers check any of its products. */
export async function shopChecksPieces(tenantId: string): Promise<boolean> {
  const { data, error } = await createSupabaseServiceClient().from("products").select("id").eq("tenant_id", tenantId).not("check_by", "is", null).limit(1);
  if (error) throw new Error(`Piece check switch read failed: ${error.message}`);
  return data.length > 0;
}
