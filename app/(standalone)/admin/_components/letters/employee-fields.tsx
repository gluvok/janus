import type { Control } from "react-hook-form";
import { TextField } from "../shared/form-fields";

export const EMPTY_EMPLOYEE = {
  employee_name: "",
  employee_id: "",
  designation: "",
  department: "",
};

/** Who the letter is about, for letters to people who already work here. */
export function EmployeeFields<T extends typeof EMPTY_EMPLOYEE>({
  control: letterControl,
}: {
  control: Control<T>;
}) {
  // Every such letter has these four fields; react-hook-form can't narrow its Control to them.
  const control = letterControl as unknown as Control<typeof EMPTY_EMPLOYEE>;
  return (
    <div className="grid gap-2.5 sm:grid-cols-2 @2xl:grid-cols-4">
      <TextField control={control} name="employee_name" label="Name" />
      <TextField
        control={control}
        name="employee_id"
        label="Employee ID"
        required={false}
        spellCheck={false}
      />
      <TextField control={control} name="designation" label="Job title" />
      <TextField control={control} name="department" label="Department" required={false} />
    </div>
  );
}
