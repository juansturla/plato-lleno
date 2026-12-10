export function focusFirstError(form: HTMLFormElement, errors: object) {
  const field = [...form.elements].find((el) => (el as HTMLInputElement).name in errors)
  ;(field as HTMLElement | undefined)?.focus()
}
