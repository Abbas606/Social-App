// The src/lib folder contains shared API utilities, including the Prisma database client.
import { PrismaClient } from "@prisma/client";

export const prisma = new PrismaClient();
