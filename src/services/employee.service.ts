import { Employee, EmployeeFormValues, UserRole } from "@/types";
import { apiRequest } from "./api";

export const employeeService = {
  async list(): Promise<Employee[]> {
    return apiRequest<Employee[]>("/employees/");
  },
  async getById(id: string): Promise<Employee> {
    return apiRequest<Employee>(`/employees/${id}/`);
  },
  async create(payload: EmployeeFormValues): Promise<Employee> {
    return apiRequest<Employee>("/employees/", { method: "POST", body: payload });
  },
  async update(id: string, payload: EmployeeFormValues): Promise<Employee> {
    return apiRequest<Employee>(`/employees/${id}/`, { method: "PATCH", body: payload });
  },
  async updateRole(id: string, role: UserRole): Promise<Employee> {
    return apiRequest<Employee>(`/employees/${id}/role/`, {
      method: "PATCH",
      body: { role },
    });
  },
  async updateStatus(id: string, isActive: boolean): Promise<Employee> {
    return apiRequest<Employee>(`/employees/${id}/status/`, {
      method: "PATCH",
      body: { is_active: isActive },
    });
  },
  async updateApproval(
    id: string,
    approvalStatus: "APPROVED" | "REJECTED",
    rejectionReason?: string
  ): Promise<Employee> {
    return apiRequest<Employee>(`/employees/${id}/approval/`, {
      method: "PATCH",
      body: {
        approvalStatus,
        ...(rejectionReason ? { rejectionReason } : {}),
      },
    });
  },
  async toggleStatus(id: string, status: "Active" | "Inactive"): Promise<Employee> {
    return this.updateStatus(id, status === "Active");
  },
};
