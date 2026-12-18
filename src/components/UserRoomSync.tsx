import { useEffect, useRef } from "react";
import { useAuraDevice } from "../hooks/useAuraDevice";
import { updateDeviceRow } from "../lib/supabase";
import {
  DEVICE_ROOM_KEY,
  fetchUserRooms,
  isVisibleRoomRow,
  pickPrimaryRoomCodes,
  saveUserRoomCodes,
} from "../lib/userRooms";
import { useProfile } from "../state/profileStore";
import { useRoom } from "../state/roomStore";
import { useToast } from "./Toast";

/**
 * Keeps the signed-in user's room names and IR codes in sync with Supabase.
 * Room names are loaded after login; captured IR codes are saved after a
 * successful learn, and previously saved codes are pushed back to the board.
 */
export default function UserRoomSync() {
  const { email } = useProfile();
  const { applyRemoteRooms } = useRoom();
  const { row, learned, clearLearned, refresh } = useAuraDevice();
  const { showToast } = useToast();

  const emailRef = useRef(email);
  const hydratedFor = useRef<string | null>(null);
  const hydrating = useRef(false);
  const loginAt = useRef(0);
  const lastCodes = useRef<{ on: string; off: string } | null>(null);
  const savingCodes = useRef(false);

  useEffect(() => {
    emailRef.current = email;
    if (!email) {
      hydratedFor.current = null;
      lastCodes.current = null;
      loginAt.current = 0;
      return;
    }
    loginAt.current = Date.now();
    hydratedFor.current = null;
    lastCodes.current = null;
  }, [email]);

  useEffect(() => {
    if (!email || !row) return;
    if (hydratedFor.current === email || hydrating.current) return;

    const currentEmail = email;
    hydrating.current = true;

    (async () => {
      try {
        const rows = await fetchUserRooms(currentEmail);
        if (emailRef.current !== currentEmail) return;

        applyRemoteRooms(
          rows.filter(isVisibleRoomRow).map((item) => ({
            roomKey: item.room_key,
            roomName: item.room_name,
          })),
        );

        const { irOn, irOff } = pickPrimaryRoomCodes(rows);
        if (irOn || irOff) {
          await updateDeviceRow({
            captured_ir_on: irOn,
            captured_ir_off: irOff,
            sync_ir_trigger: true,
          });
          lastCodes.current = { on: irOn, off: irOff };
          showToast("ซิงก์ชื่อห้องและรหัส IR เดิมแล้ว");
          await refresh();
        } else {
          // Do not copy another user's codes into this account. Only codes
          // captured after this login are saved automatically.
          lastCodes.current = {
            on: (row.captured_ir_on ?? "").trim(),
            off: (row.captured_ir_off ?? "").trim(),
          };
        }
        hydratedFor.current = currentEmail;
      } catch (error) {
        hydratedFor.current = currentEmail;
        showToast(
          error instanceof Error
            ? error.message
            : "ซิงก์ข้อมูลห้องของผู้ใช้ไม่สำเร็จ",
        );
      } finally {
        hydrating.current = false;
      }
    })();
  }, [email, row, applyRemoteRooms, refresh, showToast]);

  useEffect(() => {
    if (!email || !learned || !row || savingCodes.current) return;
    if (learned.at < loginAt.current) return;

    const on = (row.captured_ir_on ?? "").trim();
    const off = (row.captured_ir_off ?? "").trim();
    if (learned.kind === "on" && !on) return;
    if (learned.kind === "off" && !off) return;

    if (lastCodes.current?.on === on && lastCodes.current?.off === off) {
      clearLearned();
      return;
    }

    savingCodes.current = true;
    saveUserRoomCodes(email, DEVICE_ROOM_KEY, "Aura Device", on, off)
      .then(() => {
        lastCodes.current = { on, off };
        showToast("บันทึกรหัส IR ลงบัญชีแล้ว");
      })
      .catch((error: unknown) => {
        showToast(
          error instanceof Error
            ? error.message
            : "บันทึกรหัส IR ลงบัญชีไม่สำเร็จ",
        );
      })
      .finally(() => {
        savingCodes.current = false;
        clearLearned();
      });
  }, [email, learned, row, clearLearned, showToast]);

  return null;
}
