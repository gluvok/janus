import type { HikeLetter, RelievingLetter } from "@/lib/schemas/letters";
import { Addressee } from "./letter-page";

/** The name of someone who works here, with their job title, department and ID. */
export function EmployeeAddressee({ employee }: { employee: HikeLetter | RelievingLetter }) {
  const { employee_name, employee_id, designation, department } = employee;
  return (
    <Addressee
      name={employee_name}
      details={[
        [designation, department].filter(Boolean).join(", "),
        employee_id && `Employee\u00A0ID:\u00A0${employee_id}`,
      ]}
    />
  );
}
