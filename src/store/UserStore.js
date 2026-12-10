import { makeAutoObservable, observable } from "mobx";
import {clearSession, playerId, subscribeSession} from '../http/session';

export default class UserStore {
    constructor() {
        this._isAuth = false;
        this._user_id = 0;
        this._player_data = {};
        this._inventory_new = {};
        this._inventoryBrowse = null;
        this._filters = [];
        this._selected_type = null;
        this._loading = false;
        this._polygonOnly = false;
        this._frontierAvailable = false;
        this._frontierAdmin = false;
        makeAutoObservable(this, {_inventoryBrowse: observable.ref});
        subscribeSession(session => {
            this.reset();
            if (session.id && session.accessToken) {
                this.setUser(session.id);
                this.setIsAuth(true);
            }
        });
    }

    setIsAuth(bool) {
        this._isAuth = bool;
    }

    setPolygonOnly(value) { this._polygonOnly = Boolean(value); }
    get PolygonOnly() { return this._polygonOnly; }

    setFrontierAccess(available, admin) {
        this._frontierAvailable = available;
        this._frontierAdmin = admin;
    }

    get FrontierAvailable() { return this._frontierAvailable; }
    get FrontierAdmin() { return this._frontierAdmin; }

    setUser(user) {
        const id = playerId(typeof user === 'object' ? user?.id : user) || 0;
        if (id !== this._user_id) {
            this._player_data = {};
            this._inventory_new = {};
            this._inventoryBrowse = null;
            this._filters = [];
            this._selected_type = null;
        }
        this._user_id = id;
    }

    setPlayer(player_data) {
        this._player_data = player_data;
    }

    setPlayerInventory(inventory_new) {
        this._inventory_new = inventory_new || {};
    }

    setInventoryBrowse(browse) {
        this._inventoryBrowse = browse;
    }

    setSelectedType(selected_type) {
        this._selected_type = selected_type;
    }

    setFilters(filters) {
        this._filters = filters || [];
    }

    setLoading(loading) {
        this._loading = loading;
    }

    addFilter(filter) {
        if (this._filters.length < 3) {
            this._filters.push(filter);
        }
    }

    removeFilter(index) {
        if (index >= 0 && index < this._filters.length) {
            this._filters.splice(index, 1);
        }
    }

    clearFilters() {
        this._filters = [];
    }

    updateFilter(index, updates) {
        if (index >= 0 && index < this._filters.length) {
            this._filters[index] = { ...this._filters[index], ...updates };
        }
    }

    // Геттеры
    get IsAuth() {
        return this._isAuth;
    }

    get isAuth() {
        return this._isAuth;
    }

    get user() {
        return { id: this._user_id };
    }
    
    get player_data() {
        return this._player_data;
    }
    
    get inventory_new() {
        return this._inventory_new || {};
    }
    
    get inventoryBrowse() {
        return this._inventoryBrowse;
    }

    get selected_type() {
        return this._selected_type;
    }
    
    get filters() {
        return this._filters;
    }

    get loading() {
        return this._loading;
    }

    reset() {
        this.setIsAuth(false);
        this.setPolygonOnly(false);
        this.setFrontierAccess(false, false);
        this.setUser(0);
        this.setPlayer({});
        this.setPlayerInventory({});
        this.setFilters([]);
        this.setSelectedType(null);
        this.setInventoryBrowse(null);
        this.setLoading(false);
    }

    logout() {
        clearSession();
        this.reset();
        window.location.href = '/notauth';
    }
}
