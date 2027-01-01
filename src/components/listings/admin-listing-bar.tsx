"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Trash2, BadgeCheck, Star, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  adminSetListingHiddenAction,
  adminDeleteListingAction,
  adminToggleEditorialPickAction,
  adminToggleHomeFeaturedAction,
} from "@/lib/actions/admin-listing";

interface Props {
  listingId: string;
  isHidden: boolean;
  isEditorialPick: boolean;
  isHomeFeatured: boolean;
}

export function AdminListingBar({ listingId, isHidden, isEditorialPick, isHomeFeatured }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  function run(key: string, fn: () => Promise<{ error?: string }>, okText: string, after?: () => void) {
    setBusy(key);
    setMessage(null);
    startTransition(async () => {
      const res = await fn();
      setBusy(null);
      if (res.error) {
        setDeleteOpen(false);
        setMessage({ ok: false, text: res.error });
        return;
      }
      setMessage({ ok: true, text: okText });
      if (after) after();
      else router.refresh();
    });
  }

  const disabled = isPending;

  return (
    <div className="rounded-xl border border-violet-200 bg-violet-50 p-3 space-y-2">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-800">
        <ShieldCheck className="h-4 w-4" />
        เครื่องมือแอดมิน
        {isHidden && (
          <span className="ml-1 rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] font-medium text-white">
            ซ่อนอยู่ — ผู้ใช้ทั่วไปมองไม่เห็น
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {/* ซ่อน / แสดง */}
        <Button
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={() =>
            run(
              "hide",
              () => adminSetListingHiddenAction(listingId, !isHidden),
              isHidden ? "แสดงประกาศแล้ว" : "ซ่อนประกาศแล้ว"
            )
          }
        >
          {isHidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
          {busy === "hide" ? "กำลังบันทึก..." : isHidden ? "แสดงประกาศ" : "ซ่อน"}
        </Button>

        {/* ฝากเซ้ง-ประเมินคืนทุน */}
        <Button
          size="sm"
          variant={isEditorialPick ? "default" : "outline"}
          className={isEditorialPick ? "bg-amber-500 hover:bg-amber-600 text-white" : ""}
          disabled={disabled}
          onClick={() =>
            run(
              "pick",
              () => adminToggleEditorialPickAction(listingId, !isEditorialPick),
              isEditorialPick ? "เอาออกจากฝากเซ้ง-ประเมินคืนทุนแล้ว" : "เพิ่มเข้าฝากเซ้ง-ประเมินคืนทุนแล้ว"
            )
          }
        >
          <BadgeCheck className="h-4 w-4" />
          {busy === "pick"
            ? "กำลังบันทึก..."
            : isEditorialPick
            ? "✓ ฝากเซ้ง-ประเมินคืนทุน"
            : "ฝากเซ้ง-ประเมินคืนทุน"}
        </Button>

        {/* ประกาศแนะนำ (บนสุดหน้าแรก) */}
        <Button
          size="sm"
          variant={isHomeFeatured ? "default" : "outline"}
          className={isHomeFeatured ? "bg-orange-500 hover:bg-orange-600 text-white" : ""}
          disabled={disabled}
          onClick={() =>
            run(
              "home",
              () => adminToggleHomeFeaturedAction(listingId, !isHomeFeatured),
              isHomeFeatured ? "เอาออกจากประกาศแนะนำแล้ว" : "ปักเป็นประกาศแนะนำหน้าแรกแล้ว"
            )
          }
        >
          <Star className="h-4 w-4" />
          {busy === "home"
            ? "กำลังบันทึก..."
            : isHomeFeatured
            ? "✓ ประกาศแนะนำ (หน้าแรก)"
            : "ประกาศแนะนำ (หน้าแรก)"}
        </Button>

        {/* ลบ */}
        <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
          <AlertDialogTrigger asChild>
            <Button
              size="sm"
              variant="outline"
              disabled={disabled}
              className="text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
            >
              <Trash2 className="h-4 w-4" />
              ลบ
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>ลบประกาศนี้ถาวร?</AlertDialogTitle>
              <AlertDialogDescription>
                ประกาศและรูปภาพทั้งหมดจะถูกลบ และกู้คืนไม่ได้ ถ้าแค่ไม่อยากให้คนเห็น ให้ใช้ปุ่ม &quot;ซ่อน&quot; แทน
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>ยกเลิก</AlertDialogCancel>
              <AlertDialogAction
                disabled={disabled}
                className="bg-red-500 hover:bg-red-600 text-white"
                onClick={(e) => {
                  e.preventDefault();
                  run(
                    "delete",
                    () => adminDeleteListingAction(listingId),
                    "ลบประกาศแล้ว",
                    () => {
                      setDeleteOpen(false);
                      router.push("/admin");
                    }
                  );
                }}
              >
                {busy === "delete" ? "กำลังลบ..." : "ลบประกาศ"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      {message && (
        <p className={`text-xs ${message.ok ? "text-green-700" : "text-red-600"}`}>{message.text}</p>
      )}
    </div>
  );
}
