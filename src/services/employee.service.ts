import { Employee, EmployeeFormValues } from "@/types";
import { apiRequest } from "./api";

export const employeeService = {
  async list(): Promise<Employee[]> {
    return apiRequest<Employee[]>("/employees/");
  },
  async create(payload: EmployeeFormValues): Promise<Employee> {
    return apiRequest<Employee>("/employees/", { method: "POST", body: payload });
  },
  async update(id: string, payload: EmployeeFormValues): Promise<Employee> {
    return apiRequest<Employee>(`/employees/${id}/`, { method: "PATCH", body: payload });
  },
  async toggleStatus(id: string, status: "Active" | "Inactive"): Promise<Employee> {
    return apiRequest<Employee>(`/employees/${id}/`, {
      method: "PATCH",
      body: { status },
    });
  },
};
