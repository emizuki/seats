import "server-only";
import { connect } from "@/db/client";

export const db = connect(process.env.DATABASE_URL!);
