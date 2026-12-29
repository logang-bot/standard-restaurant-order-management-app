import { useState } from 'react'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { RadioPills, SwitchField, TextField, useForm } from '@/components/ui/form'
import { FormDialog } from '@/components/ui/form-dialog'
import { useToast } from '@/components/ui/toast'
import { useMenu, type Category, type MenuItem } from '@/lib/menu'
import { formatAmount, parseMoney } from '@/lib/money'
import { es } from '@/strings/es'
import { CategoryDot } from './parts'

type Field = 'name' | 'category' | 'price' | 'visible'

/** The details as the form shows them. */
function draftOf(item: MenuItem | undefined, categoryId: number) {
  return {
    name: item?.name ?? '',
    categoryId: item?.categoryId ?? categoryId,
    price: item ? formatAmount(item.priceCentavos) : '',
    description: item?.description ?? '',
    shortName: item?.shortName ?? '',
    popular: item?.popular ?? false,
    available: !item?.soldOut,
    active: item?.active ?? true,
  }
}
type Draft = ReturnType<typeof draftOf>

/** The details as the API takes them. */
function bodyOf(draft: Draft, priceCentavos: number) {
  return {
    name: draft.name.trim(),
    categoryId: draft.categoryId,
    priceCentavos,
    description: draft.description.trim(),
    shortName: draft.shortName.trim(),
    popular: draft.popular,
    soldOut: !draft.available,
    active: draft.active,
  }
}

/** Creates an item in `categoryId`, or edits `item`. */
export function ItemForm({
  item,
  categoryId,
  categories,
  onClose,
  onSaved,
}: {
  item?: MenuItem
  categoryId: number
  categories: Category[]
  onClose: () => void
  onSaved: (id: number, categoryId: number) => void
}) {
  const { change } = useMenu()
  const { showDone } = useToast()
  const { form, errors, saving, refuse, clearError, save } = useForm<Field>()
  // As it was when the form opened: only what differs from it is sent, so a
  // change made meanwhile elsewhere, or a new business day, isn't undone.
  const [initial] = useState(() => draftOf(item, categoryId))
  const [draft, setDraft] = useState(initial)
  const text = es.items

  function set(changes: Partial<Draft>, field?: Field) {
    setDraft((current) => ({ ...current, ...changes }))
    if (field) clearError(field)
  }

  function submit() {
    const priceCentavos = parseMoney(draft.price)
    const nameMissing = !draft.name.trim()
    if (nameMissing || priceCentavos === null) {
      return refuse({
        ...(nameMissing && { name: text.nameMissing }),
        ...(priceCentavos === null && { price: text.priceInvalid }),
      })
    }
    const { active, ...details } = bodyOf(draft, priceCentavos)

    if (!item) {
      return void save(async () => {
        const id = await change('POST', '/api/menu/items', details)
        showDone(text.created(details.name))
        onSaved(id, details.categoryId)
      }, fieldOf)
    }

    const before = bodyOf(initial, item.priceCentavos)
    const changes = Object.fromEntries(
      Object.entries({ ...details, active }).filter(
        ([key, value]) => value !== before[key as keyof typeof before],
      ),
    )
    if (Object.keys(changes).length === 0) return onClose()
    void save(async () => {
      const id = await change('PATCH', `/api/menu/items/${item.id}`, changes)
      const done = active === initial.active ? text.saved : active ? text.shownDone : text.hiddenDone
      showDone(done(details.name))
      onSaved(id, details.categoryId)
    }, fieldOf)
  }

  function fieldOf(code: string): Field | undefined {
    if (code === 'item_name_taken') return 'name'
    if (code !== 'category_hidden') return undefined
    // Showing it where it already was, or choosing that category.
    return item && draft.categoryId === initial.categoryId ? 'visible' : 'category'
  }

  const choices = categories.filter(
    ({ id, active }) => active || id === initial.categoryId || id === draft.categoryId,
  )

  return (
    <FormDialog
      title={item ? text.edit : text.new}
      submitLabel={item ? es.menu.saveChanges : text.add}
      form={form}
      saving={saving}
      error={errors.form}
      onSubmit={submit}
      onClose={onClose}
    >
      <TextField
        id="item-name"
        label={es.menu.name}
        maxLength={60}
        placeholder={text.namePlaceholder}
        error={errors.name}
        value={draft.name}
        onChange={(event) => set({ name: event.target.value }, 'name')}
      />
      <RadioPills
        legend={text.category}
        options={choices.map(({ id, name, color, active }) => ({
          value: id,
          label: active ? name : `${name} (${es.categories.hidden})`,
          mark: <CategoryDot color={color} />,
        }))}
        value={draft.categoryId}
        onChange={(id) => set({ categoryId: id }, 'category')}
        error={errors.category}
      />
      <TextField
        id="item-price"
        label={text.price}
        prefix={es.money.symbol}
        inputMode="decimal"
        className="pl-10 font-medium tabular-nums"
        placeholder={text.pricePlaceholder}
        error={errors.price}
        value={draft.price}
        onChange={(event) => set({ price: event.target.value }, 'price')}
        onBlur={() => {
          // Shows the amount understood.
          const centavos = parseMoney(draft.price)
          if (centavos !== null) set({ price: formatAmount(centavos) })
        }}
      />
      <div className="space-y-2">
        <Label htmlFor="item-description" className="leading-snug">
          {text.description}
          <span className="font-normal text-muted-foreground">{es.common.optional}</span>
        </Label>
        <Textarea
          id="item-description"
          rows={2}
          maxLength={300}
          placeholder={text.descriptionPlaceholder}
          value={draft.description}
          onChange={(event) => set({ description: event.target.value })}
        />
      </div>
      <TextField
        id="item-short-name"
        label={text.shortName}
        hint={text.shortNameHint}
        maxLength={20}
        value={draft.shortName}
        onChange={(event) => set({ shortName: event.target.value })}
      />
      <div>
        <SwitchField
          label={text.popularToggle}
          checked={draft.popular}
          onChange={(popular) => set({ popular })}
        />
        <SwitchField
          label={text.availableToggle}
          checked={draft.available}
          onChange={(available) => set({ available })}
        />
        {item && (
          <SwitchField
            label={es.menu.visible}
            checked={draft.active}
            error={errors.visible}
            onChange={(active) => set({ active }, 'visible')}
          />
        )}
      </div>
    </FormDialog>
  )
}
