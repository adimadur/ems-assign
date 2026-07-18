// import { PrismaClient } from '@prisma/client';
import { prisma } from '../utils/prisma.js';

// const prisma = new PrismaClient();

/**
 * Traverses up the management chain to ensure the proposed manager 
 * is not already a subordinate of the target employee.
 */
export const checkCircularReporting = async (employeeId: string, proposedManagerId: string): Promise<boolean> => {
  if (employeeId === proposedManagerId) return true; // Cannot manage self

  let currentManagerId: string | null = proposedManagerId;

  while (currentManagerId) {
    const manager: { managerId: string | null } | null = await prisma.employee.findUnique({
      where: { id: currentManagerId },
      select: { managerId: true }
    });

    if (!manager) break;
    if (manager.managerId === employeeId) return true; // Loop detected
    
    currentManagerId = manager.managerId;
  }

  return false;
};

/**
 * Builds a nested JSON hierarchy tree from a flat list of active employees.
 */
export const buildOrganizationTree = async () => {
  // Retrieve all active employees via an optimized query [cite: 103]
  const allEmployees = await prisma.employee.findMany({
    where: { status: 'ACTIVE', isDeleted: false },
    select: { id: true, name: true, designation: true, managerId: true, profileImage: true }
  });

  type EmployeeNode = {
    id: string;
    name: string;
    designation: string;
    managerId: string | null;
    profileImage: string | null;
    reportees: EmployeeNode[];
  };

  const employeeMap = new Map<string, EmployeeNode>();
  const roots: EmployeeNode[] = [];

  // Initialize map
  allEmployees.forEach(emp => {
    employeeMap.set(emp.id, { ...emp, reportees: [] });
  });

  // Build Tree
  allEmployees.forEach(emp => {
    const currentEmployee = employeeMap.get(emp.id);

    if (!currentEmployee) {
      return;
    }

    if (emp.managerId) {
      const managerNode = employeeMap.get(emp.managerId);
      if (managerNode) {
        managerNode.reportees.push(currentEmployee);
        return;
      }
    }

    {
      // Top-level entries (managerId: null or manager absent)
      roots.push(currentEmployee);
    }
  });

  return roots;
};
