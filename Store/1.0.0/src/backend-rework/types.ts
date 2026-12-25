export type Space = {
    id: number | bigint,
    name: string,
    iconBase64: string | null,
    creationDate: string,
    updatedDate: string
}

export type Category = {
    id: number | bigint,
    parentCategory: number | bigint,
    name: string,
    creationDate: string,
    updatedDate: string,
    attributes: CategoryAttribute[]
}

export type CategoryAttribute = {
    id?: number | bigint,
    category: number | bigint,
    label: string,
    dataType: 'string' | 'number' | 'boolean' | 'date',
    isRequired: boolean
}