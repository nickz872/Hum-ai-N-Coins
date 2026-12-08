export interface Wallet {
  id: string;
  full_name: string;
  balance: string;
  is_admin: boolean;
  color: string;
  created_at: string;
}
export interface Activity {
  id: string;
  type: "opened" | "release" | "send";
  actor_id: string;
  target_id: string | null;
  amount: string;
  text: string;
  created_at: string;
}
export interface Snapshot {
  me: string;
  treasury: string | null;
  wallets: Wallet[];
  activity: Activity[];
}
