class Card {
    constructor(name, description, price, oldPrice, image) {
        this.name = name;
        this.description = description;
        this.price = price;
        this.oldPrice = oldPrice;
        this.image = image;
    }
}

let cards = JSON.parse(localStorage.getItem("cards"));

if (cards == null) {
    cards = [
        new Card("BISTRUP", "Стул обеденный оливковый/дуб", 60, 100, "img/6e8252728e491c1c49a9d0ad9e4e4b15629df06e.png"),
        new Card("RYPESTARR", "Ковер черный", 60, 100, "img/8b4c6344c0c5ca66e2fa388c0a2d23e30e388b63.png"),
        new Card("BISTRUP", "Стул обеденный коричневый", 60, 100, "img/9f9a91b697a8e4eea25c85b7be7e58ad7d2cf764.png"),
        new Card("TARDRUP", "Комод из дуба", 60, 100, "img/72a32057dae42318ea237d8215d369ab1d456128.png")
    ];

    saveCards();
}

function saveCards() {
    localStorage.setItem("cards", JSON.stringify(cards));
}

function showProducts() {
    let products = document.querySelector("#products");
    products.innerHTML = "";

    for (let i = 0; i < cards.length; i++) {
        products.innerHTML += `
            <div class="card">
                <img src="${cards[i].image}">
                <p><span class="red">-40%</span></p>
                <p><b>${cards[i].name}</b></p>
                <p>${cards[i].description}</p>
                <p>★★★★★</p>
                <p class="price">${cards[i].price}$</p>
                <p class="old">${cards[i].oldPrice}$/шт.</p>
                <p>Доставка</p>
                <p>В наличии</p>
            </div>
        `;
    }
}

function showLogin() {
    document.querySelector("#loginForm").style.display = "block";
}

function loginAdmin() {
    let login = document.querySelector("#login").value;
    let password = document.querySelector("#password").value;

    if (login == "admin" && password == "12345") {
        document.querySelector("#loginForm").style.display = "none";
        document.querySelector("#adminPanel").style.display = "block";
        showAdminProducts();
    } else {
        alert("Неправильный логин или пароль");
    }
}

function showAdminProducts() {
    let list = document.querySelector("#adminProducts");
    list.innerHTML = "";

    for (let i = 0; i < cards.length; i++) {
        list.innerHTML += `
            <div class="card">
                <h3>${cards[i].name}</h3>
                <p>${cards[i].description}</p>
                <p>${cards[i].price}$</p>
                <button onclick="editProduct(${i})">Изменить</button>
                <button onclick="deleteProduct(${i})">Удалить</button>
            </div>
        `;
    }
}

function addProduct() {
    let name = document.querySelector("#name").value;
    let description = document.querySelector("#description").value;
    let price = document.querySelector("#price").value;
    let oldPrice = document.querySelector("#oldPrice").value;
    let image = document.querySelector("#image").value;

    if (name == "" || description == "" || price == "" || oldPrice == "" || image == "") {
        alert("Заполните все поля");
        return;
    }

    cards.push(new Card(name, description, price, oldPrice, image));

    saveCards();
    showProducts();
    showAdminProducts();

    document.querySelector("#name").value = "";
    document.querySelector("#description").value = "";
    document.querySelector("#price").value = "";
    document.querySelector("#oldPrice").value = "";
    document.querySelector("#image").value = "";
}

function editProduct(i) {
    let name = prompt("Название", cards[i].name);
    let description = prompt("Описание", cards[i].description);
    let price = prompt("Цена", cards[i].price);
    let oldPrice = prompt("Старая цена", cards[i].oldPrice);
    let image = prompt("Картинка", cards[i].image);

    if (name != null && description != null && price != null && oldPrice != null && image != null) {
        cards[i].name = name;
        cards[i].description = description;
        cards[i].price = price;
        cards[i].oldPrice = oldPrice;
        cards[i].image = image;

        saveCards();
        showProducts();
        showAdminProducts();
    }
}

function deleteProduct(i) {
    cards.splice(i, 1);
    saveCards();
    showProducts();
    showAdminProducts();
}

function closeAdmin() {
    document.querySelector("#adminPanel").style.display = "none";
}

showProducts();