CREATE TABLE IF NOT EXISTS spaces (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    iconBase64 TEXT,
    creationDate DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedDate DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    parentCategory INTEGER NULL,
    name TEXT NOT NULL,
    creationDate DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedDate DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (parentCategory) REFERENCES categories(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category INTEGER NOT NULL,
    name TEXT NOT NULL,
    iconBase64 TEXT,
    gallery TEXT NOT NULL DEFAULT '[]',
    creationDate DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedDate DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (category) REFERENCES categories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS categoryAttributes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category INTEGER NOT NULL,
    label TEXT NOT NULL,
    dataType TEXT NOT NULL CHECK (dataType IN ('string', 'number', 'boolean', 'date')),
    isRequired BOOLEAN DEFAULT 0,
    FOREIGN KEY (category) REFERENCES categories(id) ON DELETE CASCADE,
    UNIQUE(category, label)
);

CREATE TABLE IF NOT EXISTS itemAttributes (
    item INTEGER NOT NULL,
    attribute INTEGER NOT NULL,
    stringValue TEXT,
    numberValue REAL,
    dateValue DATETIME,
    booleanValue BOOLEAN,
    PRIMARY KEY (item, attribute),
    FOREIGN KEY (item) REFERENCES items(id) ON DELETE CASCADE,
    FOREIGN KEY (attribute) REFERENCES categoryAttributes(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS stock (
    space INTEGER NOT NULL,
    item INTEGER NOT NULL,
    onHandQuantity REAL NOT NULL DEFAULT 0,
    incomingQuantity REAL NOT NULL DEFAULT 0,
    reservedQuantity REAL NOT NULL DEFAULT 0,
    PRIMARY KEY (space, item),
    FOREIGN KEY (space) REFERENCES spaces(id) ON DELETE CASCADE,
    FOREIGN KEY (item) REFERENCES items(id) ON DELETE CASCADE
);