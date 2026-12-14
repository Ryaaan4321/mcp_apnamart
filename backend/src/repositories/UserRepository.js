import { prisma } from '../db/prisma.js';

export class UserRepository {
  constructor(prismaClient = prisma) {
    this.prisma = prismaClient;
  }

  async findByEmail(email) {
    if (!email) return null;
    return this.prisma.user.findUnique({
      where: { email: String(email).trim().toLowerCase() }
    });
  }

  async findById(id) {
    if (!id) return null;
    return this.prisma.user.findUnique({
      where: { id }
    });
  }

  async create(userData) {
    return this.prisma.user.create({
      data: userData
    });
  }
}
