import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSetCertificateChatNotices } from "@/hooks/use-certificates";
import type { Certificate, ChatNoticeOptions, ChatTrigger } from "@/types/certificates";
import { ChatNoticeChecks } from "./issue-extras";

/** Change a given certificate's Chat notices. Only Send still matters: it decides whether a later Send posts. */
export function ChatNoticesDialog({
  certificate,
  options,
  onClose,
}: {
  certificate: Certificate | null;
  options: ChatNoticeOptions;
  onClose: () => void;
}) {
  const [value, setValue] = useState<ChatTrigger[]>([]);
  const save = useSetCertificateChatNotices();

  useEffect(() => {
    if (certificate) setValue(certificate.chat_triggers ?? []);
  }, [certificate]);

  return (
    <Dialog open={certificate != null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Notices for later sends</DialogTitle>
          <DialogDescription>
            {certificate ? `${certificate.number} · ${certificate.student_name}. ` : ""}
            The certificate is already given, so only Send still matters: it decides whether a later Send posts to
            the Chat space. The student&apos;s email is never stopped.
          </DialogDescription>
        </DialogHeader>
        <ChatNoticeChecks options={options} value={value} onChange={setValue} idPrefix="row-chat" />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="brand"
            loading={save.isPending}
            onClick={() =>
              certificate && save.mutate({ id: certificate.id, chatTriggers: value }, { onSuccess: onClose })
            }
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
