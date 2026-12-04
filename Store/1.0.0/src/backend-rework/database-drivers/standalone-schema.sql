CREATE TABLE IF NOT EXISTS spaces (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    iconBase64 TEXT,
    creationDate DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    space INTEGER NOT NULL,
    parent_category INTEGER NULL,
    name TEXT NOT NULL,
    creationDate DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (space) REFERENCES spaces(id) ON DELETE CASCADE,
    FOREIGN KEY (parent_category) REFERENCES categories(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category INTEGER NOT NULL,
    name TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 0,
    iconBase64 TEXT,
    gallery TEXT NOT NULL DEFAULT '[]',
    creationDate DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (category) REFERENCES categories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS category_attributes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category INTEGER NOT NULL,
    attribute TEXT NOT NULL,
    data_type TEXT NOT NULL CHECK (data_type IN ('string', 'number', 'boolean', 'date')),
    is_required BOOLEAN DEFAULT 0,
    FOREIGN KEY (category) REFERENCES categories(id) ON DELETE CASCADE,
    UNIQUE(category, attribute)
);

CREATE TABLE IF NOT EXISTS item_attribute_values (
    item INTEGER NOT NULL,
    attribute INTEGER NOT NULL,
    value_string TEXT,
    value_number REAL,
    value_date DATETIME,
    value_boolean BOOLEAN,
    PRIMARY KEY (item, attribute),
    FOREIGN KEY (item) REFERENCES items(id) ON DELETE CASCADE,
    FOREIGN KEY (attribute) REFERENCES category_attributes(id) ON DELETE CASCADE
);