// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { expect, test } from "vitest";
import { PlateText } from "@/components/records/plate/plate-text";

test("an unread plate shows its marker with an icon; a read one is only text", () => {
  const unread = render(<PlateText plate="NO_PLATE_DETECTED" />).container;
  expect(unread.textContent).toBe("NO_PLATE_DETECTED");
  expect(unread.querySelector("svg")).not.toBeNull();

  const read = render(<PlateText plate="KA05GH3456" />).container;
  expect(read.innerHTML).toBe('<span translate="no">KA05GH3456</span>');
});
