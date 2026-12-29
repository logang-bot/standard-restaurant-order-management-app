import { useState } from 'react'
import { RadioPills, SwitchField, TextField, useForm } from '@/components/ui/form'
import { FormDialog } from '@/components/ui/form-dialog'
import { PILL } from '@/components/ui/pill'
import { useToast } from '@/components/ui/toast'
import { CATEGORY_COLORS, useMenu, type Category } from '@/lib/menu'
import { es } from '@/strings/es'
import { CategoryDot } from './parts'
import { cn } from '@/lib/utils'

/** Creates a category, or edits `category`. */
export function CategoryForm({
  category,
  onClose,
  onSaved,
}: {
  category?: Category
  onClose: () => void
  onSaved: (id: number) => void
}) {
  const { menu, change } = useMenu()
  const { showDone } = useToast()
  const { form, errors, saving, refuse, clearError, save } = useForm<'name' | 'visible'>()
  // As it was when the form opened: only what differs from it is sent.
  const [initial] = useState(() => {
    const used = menu?.categories.map((other) => other.color) ?? []
    return {
      name: category?.name ?? '',
      color: category?.color ?? CATEGORY_COLORS.find((color) => !used.includes(color)) ?? CATEGORY_COLORS[0],
      active: category?.active ?? true,
    }
  })
  const [name, setName] = useState(initial.name)
  const [color, setColor] = useState(initial.color)
  const [active, setActive] = useState(initial.active)
  const text = es.categories
  const trimmed = name.trim()

  function submit() {
    if (!trimmed) return refuse({ name: text.nameMissing })
    if (!category) {
      return void save(
        async () => {
          const id = await change('POST', '/api/menu/categories', { name: trimmed, color })
          showDone(text.created(trimmed))
          onSaved(id)
        },
        (code) => (code === 'category_name_taken' ? 'name' : undefined),
      )
    }
    const changes = {
      ...(trimmed !== initial.name && { name: trimmed }),
      ...(color !== initial.color && { color }),
      ...(active !== initial.active && { active }),
    }
    if (Object.keys(changes).length === 0) return onClose()
    void save(
      async () => {
        const id = await change('PATCH', `/api/menu/categories/${category.id}`, changes)
        const done = active === initial.active ? text.saved : active ? text.shownDone : text.hiddenDone
        showDone(done(trimmed))
        onSaved(id)
      },
      (code) =>
        code === 'category_name_taken' ? 'name'
        : code === 'category_has_visible_items' ? 'visible'
        : undefined,
    )
  }

  return (
    <FormDialog
      title={category ? text.edit : text.new}
      submitLabel={category ? es.menu.saveChanges : text.create}
      form={form}
      saving={saving}
      error={errors.form}
      onSubmit={submit}
      onClose={onClose}
    >
      <TextField
        id="category-name"
        label={es.menu.name}
        maxLength={40}
        placeholder={text.namePlaceholder}
        error={errors.name}
        value={name}
        onChange={(event) => {
          setName(event.target.value)
          clearError('name')
        }}
      />
      <RadioPills
        legend={text.color}
        options={CATEGORY_COLORS.map((value) => ({ value, label: text.colors[value], mark: <CategoryDot color={value} /> }))}
        value={color}
        onChange={setColor}
      />
      <div className="space-y-2">
        <p className="font-medium">{text.preview}</p>
        <div className="rounded-md bg-background p-4">
          <span data-testid="category-preview" className={cn(PILL, 'hover:bg-card')}>
            <CategoryDot color={color} />
            <span className={cn('min-w-0 wrap-anywhere', !trimmed && 'text-muted-foreground')}>
              {trimmed || text.namePlaceholder}
            </span>
          </span>
        </div>
      </div>
      {category && (
        <SwitchField
          label={es.menu.visible}
          checked={active}
          error={errors.visible}
          onChange={(next) => {
            setActive(next)
            clearError('visible')
          }}
        />
      )}
    </FormDialog>
  )
}
