export type RegStatus = 'invited' | 'pending' | 'approved' | 'rejected';

export const REJECT_REASONS = [
  'Competitor',
  'Government Account',
  'Not a Fit for Team Computers',
  'Other',
] as const;
export type RejectReason = (typeof REJECT_REASONS)[number];

export const STATUS_LABEL: Record<RegStatus, string> = {
  invited: 'Invited',
  pending: 'Pending Approval',
  approved: 'Approved',
  rejected: 'Rejected',
};

export interface Templates {
  subject: string;
  email: string;
  wa: string; // preview of the approved WhatsApp template text
  image: string; // public URL of the invitation image
  channels: { email: boolean; wa: boolean };
}

export interface Reminder {
  on: boolean;
  time: string; // HH:MM in the event's time zone
  email: boolean;
  wa: boolean;
  text: string;
  sentAt?: string | null; // set by the scheduler when the scheduled send runs
  sentCount?: number;
  manualAt?: string | null; // last 'Send now'
  manualCount?: number;
}

export interface EventRow {
  id: string;
  scan_token?: string | null;
  name: string;
  event_date: string; // YYYY-MM-DD
  start_time: string; // HH:MM[:SS]
  end_time: string;
  tz: string;
  venue: string;
  /** Venue name, e.g. "Taj MG Road, Bengaluru" (migration 006). `venue` is the city. */
  place?: string;
  /** Partner, e.g. "Cisco": emails say "in partnership with …" (migration 006). */
  partner?: string;
  fields: { designation?: boolean; city?: boolean; diet?: boolean };
  tpl: Partial<Templates>;
  rem: { t2?: Reminder; day?: Reminder };
  sheet_id?: string | null;
  sheet_synced_at?: string | null;
  sheet_dirty?: boolean;
  sheet_error?: string | null;
  form_sheet_id?: string | null;
  form_tab?: string | null;
  form_map?: FormMap;
  form_synced_at?: string | null;
  form_rows?: number;
  form_error?: string | null;
  created_at: string;
}

/** Which Form column (header text) feeds each delegate field. */
export type FormMap = Partial<Record<'timestamp' | 'name' | 'email' | 'phone' | 'company' | 'designation' | 'approval', string>>;

export interface Desk {
  id: string;
  event_id: string;
  name: string;
  printer_kind: 'zebra' | 'browser' | 'none';
  printer_name: string;
  printer_address: string;
  agent_seen_at: string | null;
  last_test_at: string | null;
}

export interface Delegate {
  id: string;
  event_id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  designation: string;
  extra: Record<string, string>;
  status: RegStatus;
  source: 'invite' | 'walkin' | 'form';
  token: string;
  qr: string | null;
  invited_at: string | null;
  registered_at: string | null;
  decided_by: string | null;
  decided_at: string | null;
  reason: RejectReason | null;
  reason_note: string | null;
  checked_in_at: string | null;
  checked_in_by: string | null;
  check_in_method: string | null;
  desk_id: string | null;
  level_override?: string | null;
  created_at: string;
}

export interface PrintJob {
  id: string;
  event_id: string;
  delegate_id: string | null;
  desk_id: string | null;
  kind: 'auto' | 'reprint' | 'retry' | 'walkin' | 'test';
  name: string;
  company: string;
  status: 'queued' | 'printing' | 'done' | 'failed';
  error: string | null;
  created_at: string;
  updated_at: string;
}

export interface MessageRow {
  id: string;
  delegate_id: string | null;
  kind: string;
  channel: 'email' | 'whatsapp';
  recipient: string;
  body: string;
  status: 'sent' | 'failed' | 'logged';
  error: string | null;
  created_at: string;
}

export interface Staff {
  email: string;
  name: string;
  can_approve: boolean;
  can_checkin: boolean;
}

export type CheckInResult =
  | { result: 'checked_in'; delegate: Delegate; job: PrintJob }
  | { result: 'already'; delegate: Delegate }
  | { result: 'not_approved'; delegate: Delegate }
  | { result: 'not_found' };
