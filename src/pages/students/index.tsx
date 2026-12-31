import {
  ArrowRightLeft,
  Download,
  Eye,
  GraduationCap,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Wallet,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { RowActions } from "@/components/row-actions";
import { BulkBar, TickAllBox, TickBox } from "@/components/bulk-select";
import { BulkEmailButton } from "@/components/bulk-email-button";
import { BulkMessageButtons } from "@/components/messages/message-buttons";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ListPager } from "@/components/list-pager";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/context/auth";
import { useRole } from "@/context/role";
import { useWorkspace } from "@/context/workspace";
import { useSendableChannels } from "@/hooks/use-messages";
import { useStudents } from "@/hooks/use-students";
import { useTicks } from "@/hooks/use-ticks";
import { fetchUpTo } from "@/lib/fetch-up-to";
import { apiErrorMessage } from "@/lib/api";
import { formatDate, formatPhone, initialsOf } from "@/lib/leads-format";
import { telHref, whatsappHref } from "@/lib/phone";
import { studentsService } from "@/services/students.service";
import type { ApiStudent, ApiStudentStatus } from "@/types/leads-api";
import { PaymentDialog } from "../leads/components/enrollment-dialogs";
import { TransferDialog } from "../leads/components/transfer-dialog";
import { DeleteStudentDialog } from "./delete-student-dialog";
import { StudentDetailSheet } from "./student-detail-sheet";
import { EditStudentDialog, StudentFormDialog } from "./student-form-dialog";

const STATUS_TONE: Record<ApiStudentStatus, string> = {
  active: "bg-emerald-500/10 text-emerald-700",
  inactive: "bg-muted text-muted-foreground",
  graduated: "bg-sky-500/10 text-sky-700",
  dropped: "bg-destructive/10 text-destructive",
  transferred: "bg-amber-500/10 text-amber-700",
};

const STATUS_FILTERS: { value: string; label: string }[] = [
  { value: "all", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "graduated", label: "Graduated" },
  { value: "dropped", label: "Dropped" },
  { value: "transferred", label: "Transferred" },
];

export default function StudentsPage() {
  const { hasPerm } = useAuth();
  const canEdit = hasPerm("student.change_student");
  const canPay = useRole().can("payment.record");
  const canDelete = hasPerm("student.delete_student");
  const { can } = useRole();
  const { workspaces } = useWorkspace();
  const canMessage = useSendableChannels().length > 0;
  // Moving a student needs its own right, and another workspace to move to.
  const canMove = can("students.transfer") && workspaces.length > 1;
  // Ticks show for anyone who can email, message or move the ticked students.
  const canTick = can("email.send") || canMessage || canMove;
  const [moving, setMoving] = useState<{ id: number; name: string }[]>([]);
  const [deleting, setDeleting] = useState<ApiStudent | null>(null);
  const [paying, setPaying] = useState<{ lead: number; name: string } | null>(null);
  const [editId, setEditId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [formOpen, setFormOpen] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const params = useMemo(
    () => ({
      page,
      page_size: pageSize,
      search: debounced || undefined,
      status: status === "all" ? undefined : status,
    }),
    [page, pageSize, debounced, status],
  );

  const { data, isLoading } = useStudents(params);
  const rows = useMemo(() => data?.results ?? [], [data]);
  const count = data?.count ?? 0;

  // Ticks clear when the filter or page changes; "Select all" takes what the filter shows, up to 200.
  const ticks = useTicks<number>(params);
  const [fetched, setFetched] = useState<ApiStudent[]>([]);
  const [selectingAll, setSelectingAll] = useState(false);
  const people = useMemo(() => {
    const byId = new Map([...fetched, ...rows].map((r) => [r.id, r]));
    return ticks.ids.flatMap((id) => {
      const st = byId.get(id);
      return st?.lead != null ? [{ id: st.lead, name: st.full_name, email: st.email }] : [];
    });
  }, [fetched, rows, ticks.ids]);
  const cols = canTick ? 7 : 6;

  async function selectAll() {
    setSelectingAll(true);
    try {
      const all = await fetchUpTo((p, size) => studentsService.list({ ...params, page: p, page_size: size }));
      setFetched(all);
      ticks.setMany(all.map((r) => r.id), true);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not tick every student"));
    } finally {
      setSelectingAll(false);
    }
  }

  async function handleExport() {
    setExporting(true);
    try {
      // Export honours the active filters (same query params as the list).
      await studentsService.exportCsv({
        search: params.search,
        status: params.status,
        ordering: "-created_at",
      });
    } catch (err) {
      toast.error(apiErrorMessage(err, "Export failed"));
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Students</h1>
          <p className="font-general-sans mt-1 leading-5 text-[#4a5565]">
            Enrolled students.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button loading={exporting} variant="outline" onClick={handleExport} disabled={exporting}>
            <Download /> Export CSV
          </Button>
          {hasPerm("student.add_student") && (
            <Button aria-keyshortcuts="N" variant="brand" onClick={() => setFormOpen(true)}>
              <Plus /> New student
            </Button>
          )}
        </div>
      </div>

      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="flex flex-wrap items-center gap-2 border-b p-4">
          <div className="relative min-w-[16rem] flex-1">
            <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
            <Input
              placeholder="Search students, ID, phone..."
              className="pl-9"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select
            value={status}
            onValueChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="h-9 min-w-[10rem]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_FILTERS.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              {canTick && (
                <TableHead className="w-10 pl-4">
                  <TickAllBox ticks={ticks} ids={rows.map((r) => r.id)} label="Tick all students on this page" />
                </TableHead>
              )}
              <TableHead>Student</TableHead>
              <TableHead>Student ID</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Enrolled</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="pr-4 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading &&
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={cols}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ))}
            {!isLoading && rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={cols} className="py-12 text-center">
                  <GraduationCap className="text-muted-foreground mx-auto size-6" />
                  <p className="mt-2 text-sm font-semibold">No students yet</p>
                </TableCell>
              </TableRow>
            )}
            {rows.map((s) => (
              <TableRow
                key={s.id}
                className="cursor-pointer"
                data-state={ticks.has(s.id) ? "selected" : undefined}
                onClick={() => setDetailId(s.id)}
              >
                {canTick && (
                  <TableCell className="pl-4" onClick={(e) => e.stopPropagation()}>
                    <TickBox ticks={ticks} id={s.id} label={`Tick ${s.full_name}`} />
                  </TableCell>
                )}
                <TableCell>
                  <div className="flex items-center gap-3">
                    <span className="bg-brand-fixed-dim/30 text-brand-container flex size-9 items-center justify-center rounded-full text-xs font-bold">
                      {initialsOf(s.full_name)}
                    </span>
                    <div>
                      <p className="font-semibold">{s.full_name}</p>
                      {s.email && <p className="text-muted-foreground text-xs">{s.email}</p>}
                    </div>
                  </div>
                </TableCell>
                <TableCell className="font-mono text-sm">{s.student_id}</TableCell>
                <TableCell className="text-muted-foreground text-sm">{s.phone ? formatPhone(s.phone) : ""}</TableCell>
                <TableCell className="text-muted-foreground text-sm">
                  {s.enrolled_at ? formatDate(s.enrolled_at) : "—"}
                </TableCell>
                <TableCell>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${STATUS_TONE[s.status]}`}>
                    {s.status}
                  </span>
                </TableCell>
                <TableCell className="pr-4" onClick={(e) => e.stopPropagation()}>
                  <RowActions
                    menuLabel={`Actions for ${s.full_name}`}
                    actions={[
                      !!s.phone && {
                        key: "call",
                        label: "Call",
                        icon: <Phone />,
                        href: telHref(s.phone),
                        inline: "always",
                        iconOnly: true,
                      },
                      !!s.phone && {
                        key: "whatsapp",
                        label: "WhatsApp",
                        icon: <MessageCircle />,
                        href: whatsappHref(s.phone),
                        external: true,
                        inline: "medium",
                        iconOnly: true,
                      },
                      canPay &&
                        s.lead != null && {
                          key: "pay",
                          label: "Record payment",
                          icon: <Wallet />,
                          onSelect: () => setPaying({ lead: s.lead!, name: s.full_name }),
                          inline: "medium",
                        },
                      { key: "view", label: "View", icon: <Eye />, onSelect: () => setDetailId(s.id), inline: "menu", separator: true },
                      canEdit && { key: "edit", label: "Edit", icon: <Pencil />, onSelect: () => setEditId(s.id), inline: "menu" },
                      canMove &&
                        s.lead != null && {
                          key: "move",
                          label: "Move to another workspace",
                          icon: <ArrowRightLeft />,
                          onSelect: () => setMoving([{ id: s.id, name: s.full_name }]),
                          inline: "menu",
                        },
                      canDelete && {
                        key: "delete",
                        label: "Delete",
                        icon: <Trash2 />,
                        onSelect: () => setDeleting(s),
                        inline: "menu",
                        destructive: true,
                        separator: true,
                      },
                    ]}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <ListPager
          page={page}
          pageSize={pageSize}
          count={data?.count ?? 0}
          noun="students"
          onPage={setPage}
          onPageSize={(n) => {
            setPageSize(n);
            setPage(1);
          }}
        />
      </div>

      <BulkBar
        ticks={ticks}
        selectAll={
          count > rows.length
            ? { label: `Select all ${Math.min(count, ticks.limit)} matching`, onSelect: () => void selectAll(), loading: selectingAll }
            : undefined
        }
      >
        <BulkEmailButton target="students" ids={ticks.ids} people={people} onSent={ticks.clear} />
        <BulkMessageButtons target="students" ids={ticks.ids} onSent={ticks.clear} />
        {canMove && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              // A student without a lead can't move; the server refuses the whole list with one.
              const byId = new Map([...fetched, ...rows].map((r) => [r.id, r]));
              const picked = ticks.ids.flatMap((id) => {
                const st = byId.get(id);
                return st?.lead != null ? [{ id, name: st.full_name }] : [];
              });
              const left = ticks.ids.length - picked.length;
              if (left > 0) toast.info(`${left} ticked ${left === 1 ? "student has" : "students have"} no lead and can't move.`);
              setMoving(picked);
            }}
          >
            <ArrowRightLeft /> Move to another workspace
          </Button>
        )}
      </BulkBar>
      <TransferDialog
        open={moving.length > 0}
        students={moving}
        onClose={() => setMoving([])}
        onMoved={() => {
          if (moving.length > 1) ticks.clear();
        }}
      />

      <StudentFormDialog open={formOpen} onClose={() => setFormOpen(false)} />
      <EditStudentDialog studentId={editId} onClose={() => setEditId(null)} />
      <PaymentDialog
        open={paying != null}
        onClose={() => setPaying(null)}
        leadId={paying?.lead}
        leadName={paying?.name}
        converted
      />

      <StudentDetailSheet studentId={detailId} onClose={() => setDetailId(null)} />
      <DeleteStudentDialog student={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}
