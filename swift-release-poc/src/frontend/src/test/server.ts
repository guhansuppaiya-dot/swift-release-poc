import { setupServer } from "@/test/mockHttp";
import { handlers } from "@/test/handlers";

export const server = setupServer(...handlers);
