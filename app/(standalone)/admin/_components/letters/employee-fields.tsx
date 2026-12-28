import { TextField } from "../shared/form-fields";

export const EMPTY_EMPLOYEE = {
  employee_name: "",
  employee_id: "",
  designation: "",
  department: "",
};

/** Who the letter is about, for letters to people who already work here. */
export function EmployeeFields() {
  return (
    <div className="grid gap-2.5 sm:grid-cols-2 @2xl:grid-cols-4">
      <TextField<typeof EMPTY_EMPLOYEE>
        name="employee_name"
        label="Name"
        placeholder="e.g. Priya Sharma…"
      />
      <TextField<typeof EMPTY_EMPLOYEE>
        name="employee_id"
        label="Employee ID"
        required={false}
        spellCheck={false}
        placeholder="e.g. EMP-104…"
      />
      <TextField<typeof EMPTY_EMPLOYEE>
        name="designation"
        label="Job Title"
        placeholder="e.g. Site Supervisor…"
      />
      <TextField<typeof EMPTY_EMPLOYEE>
        name="department"
        label="Department"
        required={false}
        placeholder="e.g. Operations…"
      />
    </div>
  );
}
